"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type {
  PhiTreeNodeIdentity,
  PhiTreeProviderMutationRequest,
  PhiTreeProviderMutationResult,
  PhiTreeQuery,
  PhiTreeQueryValue,
  PhiTreeSourceBinding,
} from "../../../types/tree-widget";
import {
  PhiTreeProviderError,
  readPhiTreeNodePath as readPath,
  readPhiTreeProviderError,
  readPhiTreeProviderMutationResult,
  readPhiTreeProviderQueryResult,
} from "../../../types/tree-widget";
import { validatePhiTableProviderFieldValue } from "../../../types/table-widget";
import { usePhiTreeProvider } from "../../widgets/client/shared/phi-tree-provider";
import { usePhiIntlLocale, usePhiIntlTimeZone } from "../../root/phi-intl-locale";

type TreeNode = Record<string, unknown>;
type MutationInput = PhiTreeProviderMutationRequest extends infer TRequest
  ? TRequest extends PhiTreeProviderMutationRequest
    ? Omit<TRequest, "resourceKey" | "params" | "signal">
    : never
  : never;

function patchNode(
  nodes: readonly TreeNode[],
  identityPath: string,
  identity: PhiTreeNodeIdentity,
  patch: Record<string, unknown>,
) {
  return nodes.map((node) => String(readPath(node, identityPath)) === String(identity) ? { ...node, ...patch } : node);
}

function moveNodeOptimistically(
  nodes: readonly TreeNode[],
  identityPath: string,
  parentPath: string,
  request: {
    movedNodeIdentity: PhiTreeNodeIdentity;
    targetParentNodeIdentity: PhiTreeNodeIdentity | null;
    beforeNodeIdentity: PhiTreeNodeIdentity | null;
    afterNodeIdentity: PhiTreeNodeIdentity | null;
  },
) {
  const movedIndex = nodes.findIndex((node) => String(readPath(node, identityPath)) === String(request.movedNodeIdentity));
  if (movedIndex < 0) return nodes;
  const moved = { ...nodes[movedIndex], [parentPath]: request.targetParentNodeIdentity };
  const remaining = nodes.filter((_, index) => index !== movedIndex);
  let insertIndex = request.beforeNodeIdentity == null ? -1 : remaining.findIndex((node) =>
    String(readPath(node, identityPath)) === String(request.beforeNodeIdentity));
  if (insertIndex < 0 && request.afterNodeIdentity != null) {
    const afterIndex = remaining.findIndex((node) =>
      String(readPath(node, identityPath)) === String(request.afterNodeIdentity));
    insertIndex = afterIndex < 0 ? -1 : afterIndex + 1;
  }
  if (insertIndex < 0) {
    const siblingIndexes = remaining.flatMap((node, index) =>
      String(readPath(node, parentPath)) === String(request.targetParentNodeIdentity) ? [index] : []);
    insertIndex = siblingIndexes.length ? siblingIndexes.at(-1)! + 1 : remaining.length;
  }
  return [...remaining.slice(0, insertIndex), moved, ...remaining.slice(insertIndex)];
}

/**
 * Puts one moved node back where the snapshot from before its move had it: its old parent and its old
 * place among the nodes, and nothing else. Whatever other changes landed since stay.
 */
function restoreMovedNode(
  nodes: readonly TreeNode[],
  previous: readonly TreeNode[],
  identityPath: string,
  parentPath: string,
  movedNodeIdentity: PhiTreeNodeIdentity,
) {
  const matches = (node: TreeNode) => String(readPath(node, identityPath)) === String(movedNodeIdentity);
  const previousIndex = previous.findIndex(matches);
  const current = nodes.find(matches);
  if (previousIndex < 0 || !current) return nodes;
  const remaining = nodes.filter((node) => !matches(node));
  const restored = { ...current, [parentPath]: readPath(previous[previousIndex]!, parentPath) ?? null };
  const insertIndex = Math.min(previousIndex, remaining.length);
  return [...remaining.slice(0, insertIndex), restored, ...remaining.slice(insertIndex)];
}

/** What a mutation changes, so a later one on the same thing supersedes it and nothing else. */
function readTreeMutationTarget(request: MutationInput) {
  if (request.kind === "field") return `field:${String(request.nodeIdentity)}:${request.fieldKey}`;
  if (request.kind === "node-move") return `move:${String(request.movedNodeIdentity)}`;
  return null;
}

function validateTree(nodes: readonly TreeNode[], identityPath: string, parentPath: string) {
  const identities = new Set<string>();
  for (const node of nodes) {
    const identity = readPath(node, identityPath);
    if (typeof identity !== "string" && typeof identity !== "number") return `Tree node is missing identity field "${identityPath}".`;
    if (identities.has(String(identity))) return `Tree Provider returned duplicate node identity "${String(identity)}".`;
    identities.add(String(identity));
  }
  const parentByIdentity = new Map(nodes.map((node) => [String(readPath(node, identityPath)), readPath(node, parentPath)]));
  // Nodes whose chain up is already walked and ends; a later walk stops there.
  const rooted = new Set<string>();
  for (const node of nodes) {
    const parent = readPath(node, parentPath);
    if (parent != null && !identities.has(String(parent))) return `Tree node references unknown parent "${String(parent)}".`;
    const seen = new Set<string>();
    let current: unknown = readPath(node, identityPath);
    while (current != null && !rooted.has(String(current))) {
      const key = String(current);
      if (seen.has(key)) return `Tree Provider returned a hierarchy cycle at "${key}".`;
      seen.add(key);
      current = parentByIdentity.get(key);
    }
    for (const key of seen) rooted.add(key);
  }
  return null;
}

/*
 * The defaults stand at module level because the reset effect below depends on them: a fresh `{}` or
 * `[]` on every render would be a new dependency each time and reset the tree on every render.
 */
const PHI_TREE_DEFAULT_INITIAL_QUERY: PhiTreeQuery = Object.freeze({});
const PHI_TREE_DEFAULT_EXPANDED_NODE_IDENTITIES: readonly PhiTreeNodeIdentity[] = Object.freeze([]);

export function usePhiTreeBinding({
  source,
  initialQuery = PHI_TREE_DEFAULT_INITIAL_QUERY,
  defaultExpandedNodeIdentities = PHI_TREE_DEFAULT_EXPANDED_NODE_IDENTITIES,
  defaultExpandAll = false,
}: {
  source: PhiTreeSourceBinding | null;
  initialQuery?: PhiTreeQuery;
  defaultExpandedNodeIdentities?: readonly PhiTreeNodeIdentity[];
  defaultExpandAll?: boolean;
}) {
  const { provider, resource, bindingError } = usePhiTreeProvider(source);
  // Sent with every query and part of what makes one new, so a live language switch asks again.
  const locale = usePhiIntlLocale();
  const timeZone = usePhiIntlTimeZone();
  const [query, setQuery] = useState(initialQuery);
  const [nodes, setNodes] = useState<readonly TreeNode[]>([]);
  const nodesRef = useRef(nodes);
  const [loading, setLoading] = useState(Boolean(source));
  const [error, setError] = useState<PhiTreeProviderError | null>(null);
  /*
   * What the last read of the source failed with, apart from `error`, which also holds a refused change
   * -- that one the person who made it has to read. A failed read is the source's failure, which the
   * Widget leaves to `PhiWidgetFailure`; only the query writes it, so an edit cannot hide the Tree.
   */
  const [queryFailure, setQueryFailure] = useState<PhiTreeProviderError | null>(null);
  const [selectedNodeIdentities, setSelectedNodeIdentities] = useState<readonly PhiTreeNodeIdentity[]>([]);
  const [checkedNodeIdentities, setCheckedNodeIdentities] = useState<readonly PhiTreeNodeIdentity[]>([]);
  const [expandedNodeIdentities, setExpandedNodeIdentities] = useState<readonly PhiTreeNodeIdentity[]>(defaultExpandedNodeIdentities);
  const [refreshRevision, setRefreshRevision] = useState(0);
  const expandedInitialSnapshot = useRef(false);
  const mutationSequence = useRef(0);
  const latestMutationByTarget = useRef(new Map<string, number>());
  const mutationControllers = useRef(new Set<AbortController>());
  const sourceKey = useMemo(() => JSON.stringify(source), [source]);

  useEffect(() => { nodesRef.current = nodes; }, [nodes]);
  useEffect(() => {
    const controllers = mutationControllers.current;
    return () => {
      for (const controller of controllers) controller.abort();
      controllers.clear();
    };
  }, []);
  /*
   * A new source, or new defaults, start the tree over -- in the render that brought them, so the query
   * effect below asks once, with the reset query, instead of first with the old one.
   *
   * The search a reader typed stays. Resetting it to the initial query showed the unfiltered tree for a
   * moment and fetched it, and the Widget's debounce put the search back 250 ms later for a third request:
   * a new binding parameter narrows what the tree is about, not what the reader is looking for.
   */
  const [renderedResetInputs, setRenderedResetInputs] = useState({ sourceKey, initialQuery, defaultExpandedNodeIdentities });
  if (
    renderedResetInputs.sourceKey !== sourceKey ||
    renderedResetInputs.initialQuery !== initialQuery ||
    renderedResetInputs.defaultExpandedNodeIdentities !== defaultExpandedNodeIdentities
  ) {
    setRenderedResetInputs({ sourceKey, initialQuery, defaultExpandedNodeIdentities });
    setNodes([]);
    setSelectedNodeIdentities([]);
    setCheckedNodeIdentities([]);
    setExpandedNodeIdentities(defaultExpandedNodeIdentities);
    setQuery((current) => (current.search ? { ...initialQuery, search: current.search } : initialQuery));
  }
  useEffect(() => {
    expandedInitialSnapshot.current = false;
  }, [defaultExpandedNodeIdentities, initialQuery, sourceKey]);

  useEffect(() => {
    if (!source || !provider || !resource) return;
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) {
        setLoading(true);
        setError(null);
        setQueryFailure(null);
      }
    });
    void provider.query({ resourceKey: source.resourceKey, query, params: source.params, locale, timeZone, signal: controller.signal })
      .then((value) => {
        if (controller.signal.aborted) return;
        const result = readPhiTreeProviderQueryResult(value);
        if (!result) throw new PhiTreeProviderError("invalid-query-result", "Tree Provider returned an invalid query result.");
        const validationError = validateTree(result.nodes, resource.nodeIdentityPath, resource.parentNodeIdentityPath);
        if (validationError) throw new PhiTreeProviderError("invalid-tree", validationError);
        nodesRef.current = result.nodes;
        setNodes(result.nodes);
        if (defaultExpandAll && !expandedInitialSnapshot.current) {
          expandedInitialSnapshot.current = true;
          setExpandedNodeIdentities(result.nodes.flatMap((node) => {
            const identity = readPath(node, resource.nodeIdentityPath);
            return identity == null ? [] : [identity as PhiTreeNodeIdentity];
          }));
        }
        setLoading(false);
      })
      .catch((queryError: unknown) => {
        if (!controller.signal.aborted) {
          setNodes([]);
          setLoading(false);
          const failure = readPhiTreeProviderError(queryError);
          setError(failure);
          setQueryFailure(failure);
        }
      });
    return () => controller.abort();
  }, [defaultExpandAll, locale, provider, query, refreshRevision, resource, source, timeZone]);

  /*
   * One change, shown before it is confirmed where the caller passes what it will look like.
   *
   * A failure takes back that change and nothing else -- the way the Table binding does: a field gets
   * its original value back, a moved node its old parent and place. Restoring the whole snapshot from
   * before the request used to throw away every change that landed in the meantime, so two quick edits
   * whose first one failed lost the second as well. A later mutation of the same target supersedes an
   * earlier one, whose answer is then not applied; leaving the tree aborts what is still in flight.
   */
  const mutate = useCallback(async (request: MutationInput, optimisticNodes?: readonly TreeNode[]) => {
    if (bindingError || !provider || !resource || !source) {
      throw new PhiTreeProviderError("provider-unavailable", bindingError ?? "Tree Provider is unavailable.");
    }
    if (!provider.mutate) throw new PhiTreeProviderError("provider-read-only", `Tree Provider "${source.providerKey}" is read-only.`);
    const previous = nodesRef.current;
    const targetKey = readTreeMutationTarget(request);
    const requestId = ++mutationSequence.current;
    if (targetKey) latestMutationByTarget.current.set(targetKey, requestId);
    const superseded = () => targetKey != null && latestMutationByTarget.current.get(targetKey) !== requestId;
    if (optimisticNodes) {
      nodesRef.current = optimisticNodes;
      setNodes(optimisticNodes);
    }
    const restore = () => {
      if (!optimisticNodes) return;
      const restored = request.kind === "field"
        ? patchNode(nodesRef.current, resource.nodeIdentityPath, request.nodeIdentity, { [request.fieldKey]: request.originalValue })
        : request.kind === "node-move"
          ? restoreMovedNode(nodesRef.current, previous, resource.nodeIdentityPath, resource.parentNodeIdentityPath, request.movedNodeIdentity)
          : nodesRef.current;
      nodesRef.current = restored;
      setNodes(restored);
    };
    const controller = new AbortController();
    mutationControllers.current.add(controller);
    try {
      const rawResult = await provider.mutate({ ...request, resourceKey: source.resourceKey, params: source.params, signal: controller.signal } as PhiTreeProviderMutationRequest);
      const result = readPhiTreeProviderMutationResult(rawResult);
      if (!result) throw new PhiTreeProviderError("invalid-mutation-result", "Tree Provider returned an invalid mutation result.");
      if (controller.signal.aborted || superseded()) return result as PhiTreeProviderMutationResult;
      if (targetKey) latestMutationByTarget.current.delete(targetKey);
      if (result.status === "rejected") {
        restore();
        setError(new PhiTreeProviderError(result.errorCode ?? "mutation-rejected", result.message ?? "Tree change was rejected."));
      } else if (request.kind === "field") {
        const canonicalValue = result.canonicalValue === undefined ? request.proposedValue : result.canonicalValue;
        const next = patchNode(nodesRef.current, resource.nodeIdentityPath, request.nodeIdentity, {
          [request.fieldKey]: canonicalValue,
          ...(result.nodePatch ?? {}),
        });
        nodesRef.current = next;
        setNodes(next);
      }
      // A refused change invalidates nothing, as in the Table: a fresh read would take the refusal off screen.
      if (result.status !== "rejected" && result.invalidation !== "none") setRefreshRevision((current) => current + 1);
      return result as PhiTreeProviderMutationResult;
    } catch (mutationError) {
      const nextError = readPhiTreeProviderError(mutationError);
      if (controller.signal.aborted) throw nextError;
      if (!superseded()) {
        if (targetKey) latestMutationByTarget.current.delete(targetKey);
        restore();
      }
      setError(nextError);
      throw nextError;
    } finally {
      mutationControllers.current.delete(controller);
    }
  }, [bindingError, provider, resource, source]);

  const commitField = useCallback(async (nodeIdentity: PhiTreeNodeIdentity, fieldKey: string, proposedValue: unknown) => {
    if (!resource) throw new PhiTreeProviderError("resource-unavailable", "Tree resource is unavailable.");
    const field = resource.fields.find((candidate) => candidate.key === fieldKey);
    if (!field?.mutable) throw new PhiTreeProviderError("field-read-only", `Tree field "${fieldKey}" is read-only.`);
    const node = nodesRef.current.find((candidate) => String(readPath(candidate, resource.nodeIdentityPath)) === String(nodeIdentity));
    // A node that offers its own choices for the field accepts only one of them.
    const validationError = validatePhiTableProviderFieldValue(field, proposedValue, node);
    if (validationError) {
      const refused = new PhiTreeProviderError("invalid-field-value", validationError.replaceAll("Table field", "Tree field"));
      setError(refused);
      throw refused;
    }
    const originalValue = node ? readPath(node, fieldKey) : undefined;
    return mutate({ kind: "field", nodeIdentity, fieldKey, originalValue, proposedValue }, patchNode(nodesRef.current, resource.nodeIdentityPath, nodeIdentity, { [fieldKey]: proposedValue }));
  }, [mutate, resource]);

  const executeAction = useCallback((actionKey: string, nodeIdentity?: PhiTreeNodeIdentity | null, actionValue?: PhiTreeQueryValue | Record<string, unknown>) =>
    mutate({ kind: "action", actionKey, nodeIdentity, selectedNodeIdentities, actionValue, query }),
  [mutate, query, selectedNodeIdentities]);

  /*
   * Async, so a move it refuses arrives as a rejection like any failed mutation -- a synchronous throw
   * passed every `.catch` on the way -- and stands as the Tree's error, where the reader sees it.
   */
  const moveNode = useCallback(async (request: Omit<Extract<MutationInput, { kind: "node-move" }>, "kind">) => {
    if (!resource) throw new PhiTreeProviderError("resource-unavailable", "Tree resource is unavailable.");
    let ancestor = request.targetParentNodeIdentity;
    while (ancestor != null) {
      if (String(ancestor) === String(request.movedNodeIdentity)) {
        const refused = new PhiTreeProviderError("invalid-node-move", "A Tree node cannot be moved into itself or one of its descendants.");
        setError(refused);
        throw refused;
      }
      const ancestorNode = nodesRef.current.find((node) =>
        String(readPath(node, resource.nodeIdentityPath)) === String(ancestor));
      ancestor = ancestorNode ? readPath(ancestorNode, resource.parentNodeIdentityPath) as PhiTreeNodeIdentity | null : null;
    }
    const optimistic = moveNodeOptimistically(
      nodesRef.current,
      resource.nodeIdentityPath,
      resource.parentNodeIdentityPath,
      request,
    );
    return mutate({ kind: "node-move", ...request }, optimistic);
  }, [mutate, resource]);

  const drop = useCallback((request: Omit<Extract<MutationInput, { kind: "drop" }>, "kind">) =>
    mutate({ kind: "drop", ...request }), [mutate]);

  return {
    provider, resource, bindingError,
    query, setQuery,
    nodes, loading, error, queryError: queryFailure,
    selectedNodeIdentities, setSelectedNodeIdentities,
    checkedNodeIdentities, setCheckedNodeIdentities,
    expandedNodeIdentities, setExpandedNodeIdentities,
    reload: () => setRefreshRevision((current) => current + 1),
    commitField, executeAction, moveNode, drop,
  };
}
