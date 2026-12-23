"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type {
  PhiTableProviderActionMutationRequest,
  PhiTableProviderDropMutationRequest,
  PhiTableProviderFieldMutationRequest,
  PhiTableProviderMutationRequest,
  PhiTableProviderMutationResult,
  PhiTableProviderQueryResult,
  PhiTableProviderResourceDescriptor,
  PhiTableProviderRowMoveMutationRequest,
  PhiTableProviderRowPatchMutationRequest,
  PhiTableQuery,
  PhiTableQueryValue,
  PhiTableRowIdentity,
  PhiTableSummaryValue,
} from "../../../types/table-widget";
import type { PhiProviderResourceSource } from "../../../types/runtime-data-provider";
import {
  checkPhiTableProviderActionRequest,
  PhiTableProviderError,
  readPhiTableProviderError,
  readPhiTableProviderQueryResult,
  validatePhiTableProviderFieldValue,
} from "../../../types/table-widget";
import {
  mergePhiTableQueryFilters,
  movePhiTableBindingRows,
  movePhiTableBindingTreeRows,
  patchPhiTableBindingRows,
  readPhiTableRowIdentity,
  readPhiTableRowValue,
  restorePhiTableBindingRowOrder,
} from "../../../helpers/table-binding";
import {
  requestPhiTableProviderMutation,
  usePhiTableProvider,
  type PhiTableProviderMutationInput,
} from "../../widgets/client/shared/phi-table-provider";
import { usePhiIntlLocale, usePhiIntlTimeZone } from "../../root/phi-intl-locale";

type TableRow = Record<string, unknown>;

function validateProviderSummary(
  resource: PhiTableProviderResourceDescriptor,
  summary: Readonly<Record<string, PhiTableSummaryValue>> | undefined,
) {
  if (!summary) return null;
  const fields = new Map((resource.summaryFields ?? []).map((field) => [field.key, field]));
  for (const [key, value] of Object.entries(summary)) {
    const field = fields.get(key);
    if (!field) return `Table Provider returned undeclared summary field "${key}".`;
    if (value === null) continue;
    if (field.type === "number" && typeof value !== "number" ||
      field.type === "boolean" && typeof value !== "boolean" ||
      (field.type === "string" || field.type === "date" || field.type === "datetime") && typeof value !== "string") {
      return `Table Provider summary field "${key}" has an invalid value.`;
    }
    if (field.type === "date" && typeof value === "string" && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return `Table Provider summary field "${key}" has an invalid date value.`;
    }
    if (field.type === "datetime" && typeof value === "string" && !Number.isFinite(Date.parse(value))) {
      return `Table Provider summary field "${key}" has an invalid datetime value.`;
    }
  }
  return null;
}

function mergePhiTableQuery(
  query: PhiTableQuery,
  patch: PhiTableQuery,
): PhiTableQuery {
  return {
    page: patch.page ?? query.page,
    pageSize: patch.pageSize ?? query.pageSize,
    cursor: patch.cursor !== undefined ? patch.cursor : query.cursor,
    search: patch.search ?? query.search,
    sorts: patch.sorts ?? query.sorts,
    filters: patch.filters === undefined
      ? query.filters
      : { ...(query.filters ?? {}), ...patch.filters },
    expandedRowIdentities: patch.expandedRowIdentities ?? query.expandedRowIdentities,
  };
}

function createPhiTableQueryKey(query: PhiTableQuery) {
  const filters = Object.fromEntries(
    Object.entries(query.filters ?? {}).sort(([left], [right]) => left.localeCompare(right)),
  );
  return JSON.stringify({
    page: query.page ?? null,
    pageSize: query.pageSize ?? null,
    cursor: query.cursor ?? null,
    search: query.search ?? "",
    sorts: query.sorts ?? [],
    filters,
    expandedRowIdentities: query.expandedRowIdentities ?? [],
  });
}

/* The expansion is part of what is asked only where the resource loads a row's children by it. */
function withoutPhiTableExpansion(query: PhiTableQuery, resource: PhiTableProviderResourceDescriptor): PhiTableQuery {
  return resource.query.lazyChildren ? query : { ...query, expandedRowIdentities: undefined };
}

/*
 * What a query asks the source for. A resource that does not page answers every row at once, so the page
 * the reader is on is no part of the request.
 */
function createPhiTableRequestKey(query: PhiTableQuery, paged: boolean) {
  return createPhiTableQueryKey(paged ? query : { ...query, page: undefined, pageSize: undefined, cursor: undefined });
}

function isPagedPhiTableResource(resource: PhiTableProviderResourceDescriptor) {
  return resource.query.pagination === "offset" || resource.query.pagination === "cursor";
}

/*
 * The list a page of a cursor-paged resource belongs to: the source and the query without its page. A
 * cursor is a place in that list and in no other, so a new search, sort, filter, page size, source or
 * binding param starts a list whose cursors are not known yet -- only its first page is.
 */
function createPhiTablePagingKey(sourceKey: string, query: PhiTableQuery) {
  const filters = Object.fromEntries(
    Object.entries(query.filters ?? {}).sort(([left], [right]) => left.localeCompare(right)),
  );
  return JSON.stringify({
    sourceKey,
    pageSize: query.pageSize ?? null,
    search: query.search ?? "",
    sorts: query.sorts ?? [],
    filters,
  });
}

type PhiTablePageCursors = {
  pagingKey: string;
  /** The cursor each known page is read with: page 1 with none, page N+1 with what page N answered. */
  cursors: ReadonlyMap<number, string | null>;
};

/**
 * What a cursor-paged list knows of its pages once one of them answered.
 *
 * The page keeps the cursor it was read with, and the page after it is the `nextCursor` it answered --
 * or none, where it answered none. The pages after that follow from the next page's own answer, so they
 * are let go: going back to page 2 and forward again reads page 3 with what page 2 says now.
 */
function rememberPhiTablePageCursors(
  known: PhiTablePageCursors | null,
  pagingKey: string,
  page: number,
  cursor: string | null,
  nextCursor: string | null,
): PhiTablePageCursors {
  const cursors = new Map<number, string | null>(
    known?.pagingKey === pagingKey
      ? [...known.cursors].filter(([knownPage]) => knownPage < page)
      : [[1, null]],
  );
  cursors.set(page, cursor);
  if (nextCursor !== null) cursors.set(page + 1, nextCursor);
  return { pagingKey, cursors };
}

function resolvePhiTableQuery(
  query: PhiTableQuery,
  externalQuery: PhiTableQuery | undefined,
  externalSearch: string | undefined,
  expandedRowIdentities: readonly PhiTableRowIdentity[],
  fixedFilters: Readonly<Record<string, PhiTableQueryValue>> | undefined,
): PhiTableQuery {
  return {
    ...query,
    ...externalQuery,
    search: externalSearch ?? externalQuery?.search ?? query.search,
    sorts: externalQuery?.sorts ?? query.sorts,
    filters: mergePhiTableQueryFilters(query, externalQuery, fixedFilters),
    expandedRowIdentities,
  };
}

type MutationInput<TRequest extends PhiTableProviderMutationRequest> = PhiTableProviderMutationInput<TRequest>;

export type PhiTableBindingInput = {
  source: PhiProviderResourceSource | null;
  initialQuery?: PhiTableQuery;
  externalQuery?: PhiTableQuery;
  /** Merged into every query last; see `PhiTableWidgetConfig.fixedFilters`. */
  fixedFilters?: Readonly<Record<string, PhiTableQueryValue>>;
  externalSearch?: string;
  defaultPageSize?: number;
  refreshKey?: string | number;
  preserveSelectedRowIdentities?: boolean;
  initialExpandedRowIdentities?: readonly PhiTableRowIdentity[];
  onData?: (data: PhiTableProviderQueryResult) => void;
  onMutation?: (result: PhiTableProviderMutationResult) => void;
};

export function usePhiTableBinding({
  source,
  initialQuery = {},
  externalQuery,
  fixedFilters,
  externalSearch,
  defaultPageSize = 20,
  refreshKey,
  preserveSelectedRowIdentities = false,
  initialExpandedRowIdentities = [],
  onData,
  onMutation,
}: PhiTableBindingInput) {
  const { provider, resource, bindingError } = usePhiTableProvider(source);
  /*
   * The reader's language and the Site's zone go with every query, and into what decides that a query
   * is new: a Provider that wrote "per month" into its rows has to write them again after a switch.
   */
  const locale = usePhiIntlLocale();
  const timeZone = usePhiIntlTimeZone();
  const [query, setQuery] = useState<PhiTableQuery>(() => ({
    page: initialQuery.page ?? 1,
    pageSize: initialQuery.pageSize ?? defaultPageSize,
    cursor: initialQuery.cursor,
    search: initialQuery.search ?? "",
    sorts: initialQuery.sorts ?? [],
    filters: initialQuery.filters,
    expandedRowIdentities: initialQuery.expandedRowIdentities,
  }));
  const [rows, setRows] = useState<readonly TableRow[]>([]);
  /*
   * The number of rows the whole query has, where the Provider counts them (`query.total` on its
   * resource), and `null` where it does not. Counting is a query of its own on a large table, so a
   * Provider answers it only where a Table shows it; the rows on this page are never put in its place.
   */
  const [total, setTotal] = useState<number | null>(null);
  /** Whether a page follows this one, for a Table that pages without a count. */
  const [hasMore, setHasMore] = useState(false);
  const [summary, setSummary] = useState<Readonly<Record<string, PhiTableSummaryValue>>>({});
  const [queryLoading, setQueryLoading] = useState(Boolean(source));
  const [pendingMutationTargets, setPendingMutationTargets] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [error, setError] = useState<PhiTableProviderError | null>(null);
  /*
   * What the last read of the source failed with, apart from `error`.
   *
   * `error` is also where a mutation's refusal lands, and that one the person who edited has to read. A
   * read that failed -- or answered rows the resource cannot stand behind -- is the source's failure,
   * which the Widget leaves to `PhiWidgetFailure`. Only the query writes it, so an edit can never make
   * the Table disappear.
   */
  const [queryFailure, setQueryFailure] = useState<PhiTableProviderError | null>(null);
  const [selectedRowIdentities, setSelectedRowIdentities] = useState<readonly PhiTableRowIdentity[]>([]);
  const [expandedRowIdentities, setExpandedRowIdentities] = useState<readonly PhiTableRowIdentity[]>(
    initialExpandedRowIdentities,
  );
  const [refreshRequest, setRefreshRequest] = useState({ revision: 0, background: false });
  const mutationSequence = useRef(0);
  const latestMutationByTarget = useRef(new Map<string, number>());
  const pendingMutationCountsByTarget = useRef(new Map<string, number>());
  const mutationControllers = useRef(new Set<AbortController>());
  const previousQueryInputs = useRef<{
    provider: unknown;
    resource: unknown;
    source: unknown;
    resolvedQueryKey: string;
    /** The query without its expanded rows: what is the same list. */
    listKey: string;
    refreshRevision: number;
    refreshKey: unknown;
    locale: string;
    timeZone: string;
  } | null>(null);
  /** What the rows now shown answer, so a page turn of an unpaged resource asks nothing again. */
  const answeredRequest = useRef<{
    provider: unknown;
    resource: unknown;
    source: unknown;
    requestKey: string;
    refreshRevision: number;
    refreshKey: unknown;
    locale: string;
    timeZone: string;
  } | null>(null);
  const acceptedResolvedQuery = useRef<{
    queryKey: string;
    refreshRevision: number;
  } | null>(null);
  const rowsRef = useRef(rows);
  const onDataRef = useRef(onData);
  const onMutationRef = useRef(onMutation);
  /*
   * The cursor each page of a cursor-paged resource was read with (`rememberPhiTablePageCursors`).
   *
   * Such a Provider cannot be asked for page 3 by its number; it reads on from where a page ended. So
   * turning the page hands it the cursor remembered for that page, and "back" the one the earlier page
   * was read with. Held with the list it belongs to (`createPhiTablePagingKey`) rather than cleared at
   * each place that starts another list, so a search, a sort, a filter, a page size or a source -- from
   * the Table's own tools, a signal or the host -- leaves no cursor of the old list behind.
   */
  const pageCursors = useRef<PhiTablePageCursors | null>(null);
  const sourceKey = useMemo(() => JSON.stringify(source), [source]);

  useEffect(() => { onDataRef.current = onData; }, [onData]);
  useEffect(() => { onMutationRef.current = onMutation; }, [onMutation]);
  useEffect(() => { rowsRef.current = rows; }, [rows]);
  useEffect(() => () => {
    for (const controller of mutationControllers.current) controller.abort();
    mutationControllers.current.clear();
  }, []);
  /*
   * A new source starts from nothing, and it does so in the render that brought it.
   *
   * The reset used to run in a microtask after the effects, so the query effect below had already
   * fetched the new source with the old page and cursor -- one request thrown away on every source or
   * `bindingParamsChange`. Adjusting state while rendering is React's way to follow a prop: the effects
   * of this render see page 1 already. It also leaves the first render alone, so an `initialQuery` page
   * and `initialExpandedRowIdentities` are no longer reset away on mount.
   */
  const [renderedSourceKey, setRenderedSourceKey] = useState(sourceKey);
  if (renderedSourceKey !== sourceKey) {
    setRenderedSourceKey(sourceKey);
    setPendingMutationTargets(new Set());
    setRows([]);
    setTotal(null);
    setHasMore(false);
    setSummary({});
    setSelectedRowIdentities([]);
    setExpandedRowIdentities([]);
    setQuery((current) => ({ ...current, page: 1, cursor: null }));
    setQueryLoading(sourceKey !== "null");
    setError(null);
    setQueryFailure(null);
  }
  // What a render cannot reset: requests in flight and the bookkeeping kept beside state.
  useEffect(() => {
    for (const controller of mutationControllers.current) controller.abort();
    mutationControllers.current.clear();
    latestMutationByTarget.current.clear();
    pendingMutationCountsByTarget.current.clear();
    rowsRef.current = [];
    answeredRequest.current = null;
  }, [sourceKey]);

  /*
   * Held by content, not identity: a caller that writes the object inline hands in a new one every
   * render, and the query effect below would fetch again each time.
   */
  const fixedFiltersKey = JSON.stringify(fixedFilters ?? null);
  const stableFixedFilters = useMemo<Readonly<Record<string, PhiTableQueryValue>> | undefined>(
    () => JSON.parse(fixedFiltersKey) ?? undefined,
    [fixedFiltersKey],
  );
  const resolvedQuery = useMemo<PhiTableQuery>(
    () => resolvePhiTableQuery(query, externalQuery, externalSearch, expandedRowIdentities, stableFixedFilters),
    [expandedRowIdentities, externalQuery, externalSearch, stableFixedFilters, query],
  );
  const resolvedQueryKey = useMemo(
    () => createPhiTableQueryKey(resolvedQuery),
    [resolvedQuery],
  );
  const pagingKey = useMemo(
    () => createPhiTablePagingKey(sourceKey, resolvedQuery),
    [resolvedQuery, sourceKey],
  );

  const updateMutationTargetPending = useCallback((targetKey: string, pending: boolean) => {
    const current = pendingMutationCountsByTarget.current.get(targetKey) ?? 0;
    const next = pending ? current + 1 : Math.max(0, current - 1);
    if (next > 0) {
      pendingMutationCountsByTarget.current.set(targetKey, next);
      if (current === 0) {
        setPendingMutationTargets((targets) => new Set(targets).add(targetKey));
      }
      return;
    }
    pendingMutationCountsByTarget.current.delete(targetKey);
    if (current > 0) {
      setPendingMutationTargets((targets) => {
        const nextTargets = new Set(targets);
        nextTargets.delete(targetKey);
        return nextTargets;
      });
    }
  }, []);

  /** `answeredQuery`: the query the rows answer -- the request's, with the Provider's `resolvedQuery` merged in. */
  const applyData = useCallback((data: PhiTableProviderQueryResult, answeredQuery: PhiTableQuery) => {
    if (!resource) return;
    if (data.rows.some((row) => readPhiTableRowIdentity(row, resource.rowIdentityPath) == null)) {
      answeredRequest.current = null;
      setRows([]);
      rowsRef.current = [];
      setTotal(null);
      setHasMore(false);
      setSummary({});
      setQueryLoading(false);
      const failure = new PhiTableProviderError(
        "missing-row-identity",
        `Table Provider row is missing identity field "${resource.rowIdentityPath}".`,
      );
      setError(failure);
      setQueryFailure(failure);
      return;
    }
    const summaryError = validateProviderSummary(resource, data.summary);
    if (summaryError) {
      answeredRequest.current = null;
      setRows([]);
      rowsRef.current = [];
      setTotal(null);
      setHasMore(false);
      setSummary({});
      setQueryLoading(false);
      const failure = new PhiTableProviderError("invalid-summary", summaryError);
      setError(failure);
      setQueryFailure(failure);
      return;
    }
    rowsRef.current = data.rows;
    setRows(data.rows);
    // A resource that does not page answers every row at once, so its rows are its count.
    const pages = isPagedPhiTableResource(resource);
    setTotal(data.total ?? (pages ? null : data.rows.length));
    if (resource.query.pagination === "cursor") {
      // A page follows exactly where a cursor to it came back: a full page without one is the last.
      const nextCursor = data.nextCursor ?? null;
      pageCursors.current = rememberPhiTablePageCursors(
        pageCursors.current,
        createPhiTablePagingKey(sourceKey, answeredQuery),
        answeredQuery.page ?? 1,
        answeredQuery.cursor ?? null,
        nextCursor,
      );
      setHasMore(nextCursor !== null);
    } else {
      const pageSize = data.pageSize ?? resolvedQuery.pageSize;
      setHasMore(data.nextCursor != null || (data.total == null && pageSize != null && data.rows.length >= pageSize));
    }
    setSummary(data.summary ?? {});
    setQueryLoading(false);
    setError(null);
    setQueryFailure(null);
    if (!preserveSelectedRowIdentities) {
      const available = new Set(data.rows.flatMap((row) => {
        const identity = readPhiTableRowIdentity(row, resource.rowIdentityPath);
        return identity == null ? [] : [String(identity)];
      }));
      setSelectedRowIdentities((current) => current.filter((identity) => available.has(String(identity))));
    }
    onDataRef.current?.(data);
    /*
     * The last row of the last page is gone: the pagination already draws the page before it, but the
     * query still asks for the one that no longer exists, so ask for the last one there is.
     */
    const answeredPage = answeredQuery.page ?? 1;
    const answeredPageSize = data.pageSize ?? answeredQuery.pageSize;
    if (resource.query.pagination === "offset" && data.rows.length === 0 && data.total != null &&
      answeredPageSize && answeredPage > 1) {
      const lastPage = Math.max(1, Math.ceil(data.total / answeredPageSize));
      if (answeredPage > lastPage) {
        // A page the outside pins is not the query's own to move.
        setQuery((current) => (current.page === answeredPage ? { ...current, page: lastPage } : current));
      }
    }
  }, [preserveSelectedRowIdentities, resolvedQuery.pageSize, resource, sourceKey]);

  useEffect(() => {
    if (!source || !provider || !resource) return;
    const paged = isPagedPhiTableResource(resource);
    const listKey = createPhiTableRequestKey({ ...resolvedQuery, expandedRowIdentities: undefined }, paged);
    const inputs = {
      provider,
      resource,
      source,
      resolvedQueryKey,
      listKey,
      refreshRevision: refreshRequest.revision,
      refreshKey,
      locale,
      timeZone,
    };
    if (
      acceptedResolvedQuery.current?.queryKey === resolvedQueryKey &&
      acceptedResolvedQuery.current.refreshRevision === refreshRequest.revision
    ) {
      acceptedResolvedQuery.current = null;
      previousQueryInputs.current = inputs;
      return;
    }
    const previous = previousQueryInputs.current;
    previousQueryInputs.current = inputs;
    const requestKey = createPhiTableRequestKey(withoutPhiTableExpansion(resolvedQuery, resource), paged);
    const answered = answeredRequest.current;
    // The rows already answer this request: a page turned within a list read whole, or a row opened or closed.
    if ((!paged || !resource.query.lazyChildren) && answered != null &&
      answered.provider === provider &&
      answered.resource === resource &&
      answered.source === source &&
      answered.requestKey === requestKey &&
      answered.refreshRevision === refreshRequest.revision &&
      answered.refreshKey === refreshKey &&
      answered.locale === locale &&
      answered.timeZone === timeZone) {
      queueMicrotask(() => {
        setQueryLoading(false);
        setError(null);
      });
      return;
    }
    const sameSource = previous != null &&
      previous.provider === provider &&
      previous.resource === resource &&
      previous.source === source &&
      previous.listKey === listKey &&
      previous.refreshKey === refreshKey &&
      previous.locale === locale &&
      previous.timeZone === timeZone;
    // A revalidation, or a row opened or closed: the list is the same, so its rows stay while it is read.
    const background = sameSource && rowsRef.current.length > 0 && (previous.refreshRevision === refreshRequest.revision
      ? previous.resolvedQueryKey !== resolvedQueryKey
      : refreshRequest.background && previous.resolvedQueryKey === resolvedQueryKey);
    const abortController = new AbortController();
    queueMicrotask(() => {
      if (!abortController.signal.aborted) {
        if (!background) setQueryLoading(true);
        setError(null);
        setQueryFailure(null);
      }
    });
    void provider.query({
      resourceKey: source.resourceKey,
      query: resolvedQuery,
      params: source.params,
      locale,
      timeZone,
      signal: abortController.signal,
    }).then((value) => {
      const data = readPhiTableProviderQueryResult(value);
      if (!data) {
        throw new PhiTableProviderError("invalid-query-result", "Table Provider returned an invalid query result.");
      }
      if (!abortController.signal.aborted) {
        const resolvedQueryPatch = data.resolvedQuery;
        let answeredQuery = resolvedQuery;
        if (resolvedQueryPatch) {
          const canonicalInternalQuery = mergePhiTableQuery(query, resolvedQueryPatch);
          const canonicalQuery = resolvePhiTableQuery(
            canonicalInternalQuery,
            externalQuery,
            externalSearch,
            expandedRowIdentities,
            stableFixedFilters,
          );
          answeredQuery = canonicalQuery;
          const canonicalQueryKey = createPhiTableQueryKey(canonicalQuery);
          if (canonicalQueryKey !== resolvedQueryKey) {
            acceptedResolvedQuery.current = {
              queryKey: canonicalQueryKey,
              refreshRevision: refreshRequest.revision,
            };
            setQuery((current) => mergePhiTableQuery(current, resolvedQueryPatch));
          }
        }
        answeredRequest.current = {
          provider,
          resource,
          source,
          requestKey: createPhiTableRequestKey(withoutPhiTableExpansion(answeredQuery, resource), paged),
          refreshRevision: refreshRequest.revision,
          refreshKey,
          locale,
          timeZone,
        };
        applyData(data, answeredQuery);
      }
    }).catch((queryError: unknown) => {
      if (!abortController.signal.aborted) {
        answeredRequest.current = null;
        if (!background) {
          setRows([]);
          rowsRef.current = [];
          setTotal(null);
          setHasMore(false);
          setSummary({});
        }
        setQueryLoading(false);
        const failure = readPhiTableProviderError(queryError);
        setError(failure);
        setQueryFailure(failure);
      }
    });
    return () => abortController.abort();
  }, [applyData, expandedRowIdentities, externalQuery, externalSearch, locale, provider, query, refreshKey, refreshRequest, resolvedQuery, resolvedQueryKey, resource, source, stableFixedFilters, timeZone]);

  const reload = useCallback(() => setRefreshRequest((current) => ({
    revision: current.revision + 1,
    background: false,
  })), []);
  const revalidate = useCallback(() => setRefreshRequest((current) => ({
    revision: current.revision + 1,
    background: true,
  })), []);

  /*
   * Turning the page, as the pagination reports it: the page and the page size.
   *
   * An offset-paged resource is asked for the page by its number. A cursor-paged one is handed the
   * cursor that page was read with (`pageCursors`), so only a page it has a cursor for can be reached --
   * the first, those read before, and the one after the page shown where it answered a `nextCursor`. A
   * page without one is not a place in the list, and asking for it does nothing. Another page size is
   * another list, and starts at its first page.
   */
  const changePage = useCallback((page: number, pageSize: number) => {
    if (resource?.query.pagination !== "cursor") {
      setQuery((current) => ({ ...current, page, pageSize, cursor: null }));
      return;
    }
    if (pageSize !== resolvedQuery.pageSize) {
      setQuery((current) => ({ ...current, page: 1, pageSize, cursor: null }));
      return;
    }
    const known = pageCursors.current?.pagingKey === pagingKey ? pageCursors.current.cursors : null;
    const cursor = page === 1 ? null : known?.get(page);
    if (cursor === undefined) return;
    setQuery((current) => ({ ...current, page, pageSize, cursor }));
  }, [pagingKey, resolvedQuery.pageSize, resource]);

  const runMutation = useCallback(async (
    request: MutationInput<PhiTableProviderMutationRequest>,
    targetKey: string,
    optimisticRows?: readonly TableRow[],
  ) => {
    if (bindingError || !provider || !resource || !source) {
      throw new PhiTableProviderError("provider-unavailable", bindingError ?? "Table Provider is unavailable.");
    }
    if (!provider.mutate) {
      throw new PhiTableProviderError("provider-read-only", `Table Provider "${source.providerKey}" is read-only.`);
    }
    const requestId = ++mutationSequence.current;
    latestMutationByTarget.current.set(targetKey, requestId);
    const previousRows = rowsRef.current;
    if (optimisticRows) {
      rowsRef.current = optimisticRows;
      setRows(optimisticRows);
    }
    updateMutationTargetPending(targetKey, true);
    setError(null);
    const abortController = new AbortController();
    mutationControllers.current.add(abortController);
    const restoreOptimisticRows = () => {
      if (!optimisticRows) return;
      if (request.kind === "field") {
        const restored = patchPhiTableBindingRows(
          rowsRef.current,
          resource.rowIdentityPath,
          request.rowIdentity,
          { [request.fieldKey]: request.originalValue },
        );
        rowsRef.current = restored;
        setRows(restored);
        return;
      }
      if (request.kind === "row") {
        const previousRow = previousRows.find((row) =>
          String(readPhiTableRowIdentity(row, resource.rowIdentityPath)) === String(request.rowIdentity));
        const restoredValues = Object.fromEntries(
          Object.keys(request.patch).map((key) => [key, previousRow ? readPhiTableRowValue(previousRow, key) : undefined]),
        );
        const restored = patchPhiTableBindingRows(
          rowsRef.current,
          resource.rowIdentityPath,
          request.rowIdentity,
          restoredValues,
        );
        rowsRef.current = restored;
        setRows(restored);
        return;
      }
      let restored = restorePhiTableBindingRowOrder(rowsRef.current, previousRows, resource.rowIdentityPath);
      if (request.kind === "row-move" && resource.hierarchy) {
        const previousRow = previousRows.find((row) =>
          String(readPhiTableRowIdentity(row, resource.rowIdentityPath)) === String(request.movedRowIdentity));
        restored = patchPhiTableBindingRows(restored, resource.rowIdentityPath, request.movedRowIdentity, {
          [resource.hierarchy.parentRowIdentityPath]: previousRow
            ? readPhiTableRowValue(previousRow, resource.hierarchy.parentRowIdentityPath)
            : null,
        });
      }
      rowsRef.current = restored;
      setRows(restored);
    };
    try {
      const result = await requestPhiTableProviderMutation(provider, source, request, abortController.signal);
      const summaryError = validateProviderSummary(resource, result.summaryPatch);
      if (summaryError) {
        throw new PhiTableProviderError("invalid-summary-patch", summaryError);
      }
      if (latestMutationByTarget.current.get(targetKey) !== requestId) return result;
      latestMutationByTarget.current.delete(targetKey);
      if (result.status === "rejected") {
        restoreOptimisticRows();
        setError(new PhiTableProviderError(result.errorCode ?? "mutation-rejected", result.message ?? "Table change was rejected."));
        onMutationRef.current?.(result);
        return result;
      }
      if (request.kind === "field") {
        const canonicalValue = result.canonicalValue === undefined ? request.proposedValue : result.canonicalValue;
        setRows((current) => {
          const next = patchPhiTableBindingRows(
            current,
          resource.rowIdentityPath,
          request.rowIdentity,
          { [request.fieldKey]: canonicalValue, ...(result.rowPatch ?? {}) },
          );
          rowsRef.current = next;
          return next;
        });
      } else if (request.kind === "row" && result.rowPatch) {
        setRows((current) => {
          const next = patchPhiTableBindingRows(
            current,
          resource.rowIdentityPath,
          request.rowIdentity,
          result.rowPatch ?? {},
          );
          rowsRef.current = next;
          return next;
        });
      } else if (request.kind === "action" && request.rowIdentity != null && result.rowPatch) {
        setRows((current) => {
          const next = patchPhiTableBindingRows(
            current,
            resource.rowIdentityPath,
            request.rowIdentity!,
            result.rowPatch ?? {},
          );
          rowsRef.current = next;
          return next;
        });
      }
      if (result.summaryPatch) {
        setSummary((current) => ({ ...current, ...result.summaryPatch }));
      }
      setError(null);
      onMutationRef.current?.(result);
      const mutatedFieldKeys = request.kind === "field"
        ? [request.fieldKey]
        : request.kind === "row"
          ? Object.keys(request.patch)
          : [];
      const activeFilterKeys = new Set(Object.entries(resolvedQuery.filters ?? {}).flatMap(([key, value]) =>
        value === undefined || value === null || value === "" || Array.isArray(value) && value.length === 0
          ? []
          : [key],
      ));
      const activeSortKeys = new Set((resolvedQuery.sorts ?? []).map((sort) => sort.key));
      const touchesActiveQuery = mutatedFieldKeys.some((key) =>
        activeFilterKeys.has(key) || activeSortKeys.has(key));
      if (result.invalidation !== "none" || touchesActiveQuery) revalidate();
      return result;
    } catch (mutationError) {
      if (latestMutationByTarget.current.get(targetKey) === requestId) {
        latestMutationByTarget.current.delete(targetKey);
        restoreOptimisticRows();
        setError(readPhiTableProviderError(mutationError));
      }
      throw mutationError;
    } finally {
      mutationControllers.current.delete(abortController);
      updateMutationTargetPending(targetKey, false);
    }
  }, [bindingError, provider, resolvedQuery.filters, resolvedQuery.sorts, resource, revalidate, source, updateMutationTargetPending]);

  const executeAction = useCallback((request: MutationInput<PhiTableProviderActionMutationRequest>) => {
    const requestError = checkPhiTableProviderActionRequest(resource, request);
    if (requestError) {
      setError(requestError);
      return Promise.reject(requestError);
    }
    return runMutation(
      request,
      `action:${request.actionKey}:${String(request.rowIdentity ?? "")}:${(request.selectedRowIdentities ?? []).map(String).join(",")}`,
    );
  }, [resource, runMutation]);

  const commitField = useCallback((request: MutationInput<PhiTableProviderFieldMutationRequest>) => {
    if (!resource) return Promise.reject(new PhiTableProviderError("provider-unavailable", "Table resource is unavailable."));
    const field = resource.fields.find((candidate) => candidate.key === request.fieldKey);
    if (!field?.mutable) {
      return Promise.reject(new PhiTableProviderError(
        "field-read-only",
        `Table field "${request.fieldKey}" is not mutable.`,
      ));
    }
    const row = field.rowOptionsPath
      ? rowsRef.current.find((candidate) =>
        String(readPhiTableRowIdentity(candidate, resource.rowIdentityPath)) === String(request.rowIdentity))
      : null;
    const validationError = validatePhiTableProviderFieldValue(field, request.proposedValue, row);
    if (validationError) {
      const fieldError = new PhiTableProviderError("field-value-invalid", validationError);
      setError(fieldError);
      return Promise.reject(fieldError);
    }
    const optimisticRows = patchPhiTableBindingRows(
      rowsRef.current,
      resource.rowIdentityPath,
      request.rowIdentity,
      { [request.fieldKey]: request.proposedValue },
    );
    return runMutation(request, `field:${String(request.rowIdentity)}:${request.fieldKey}`, optimisticRows);
  }, [resource, runMutation]);

  const commitRow = useCallback((request: MutationInput<PhiTableProviderRowPatchMutationRequest>) => {
    if (!resource) return Promise.reject(new PhiTableProviderError("provider-unavailable", "Table resource is unavailable."));
    for (const [fieldKey, proposedValue] of Object.entries(request.patch)) {
      const field = resource.fields.find((candidate) => candidate.key === fieldKey);
      if (!field?.mutable) {
        const fieldError = new PhiTableProviderError("field-read-only", `Table field "${fieldKey}" is not mutable.`);
        setError(fieldError);
        return Promise.reject(fieldError);
      }
      const row = field.rowOptionsPath
        ? rowsRef.current.find((candidate) =>
          String(readPhiTableRowIdentity(candidate, resource.rowIdentityPath)) === String(request.rowIdentity))
        : null;
      const validationError = validatePhiTableProviderFieldValue(field, proposedValue, row);
      if (validationError) {
        const fieldError = new PhiTableProviderError("field-value-invalid", validationError);
        setError(fieldError);
        return Promise.reject(fieldError);
      }
    }
    const optimisticRows = patchPhiTableBindingRows(rowsRef.current, resource.rowIdentityPath, request.rowIdentity, request.patch);
    return runMutation(request, `row:${String(request.rowIdentity)}`, optimisticRows);
  }, [resource, runMutation]);

  const moveRow = useCallback((request: MutationInput<PhiTableProviderRowMoveMutationRequest>) => {
    if (!resource || resource.rowOrdering === undefined || resource.rowOrdering === "none") {
      return Promise.reject(new PhiTableProviderError("row-ordering-disabled", "Table resource does not support row ordering."));
    }
    const hasActiveFilter = Object.values(resolvedQuery.filters ?? {}).some((value) =>
      value !== undefined && value !== null && value !== "" && (!Array.isArray(value) || value.length > 0));
    if (resolvedQuery.search?.trim() || (resolvedQuery.sorts?.length ?? 0) > 0 || hasActiveFilter) {
      const orderingError = new PhiTableProviderError(
        "row-ordering-query-active",
        "Table rows cannot be reordered while search, filters, or sorting are active.",
      );
      setError(orderingError);
      return Promise.reject(orderingError);
    }
    const optimisticRows = resource.rowOrdering === "flat"
      ? movePhiTableBindingRows(rowsRef.current, resource.rowIdentityPath, request)
      : resource.hierarchy
        ? movePhiTableBindingTreeRows(
            rowsRef.current,
            resource.rowIdentityPath,
            resource.hierarchy.parentRowIdentityPath,
            request,
          )
        : undefined;
    return runMutation(request, `row-move:${String(request.movedRowIdentity)}`, optimisticRows);
  }, [resolvedQuery.filters, resolvedQuery.search, resolvedQuery.sorts, resource, runMutation]);

  const drop = useCallback((request: MutationInput<PhiTableProviderDropMutationRequest>) => {
    const target = resource?.dropTargets?.find((capability) => capability.payloadType === request.payloadType);
    if (!target || target.modes && !target.modes.includes(request.dropMode)) {
      const dropError = new PhiTableProviderError(
        "drop-not-supported",
        `Table resource does not accept "${request.payloadType}" with mode "${request.dropMode}".`,
      );
      setError(dropError);
      return Promise.reject(dropError);
    }
    return runMutation(request, `drop:${request.payloadType}:${request.sourceObjectIdentity}`);
  }, [resource, runMutation]);

  const isFieldMutationPending = useCallback(
    (rowIdentity: PhiTableRowIdentity, fieldKey: string) =>
      pendingMutationTargets.has(`field:${String(rowIdentity)}:${fieldKey}`),
    [pendingMutationTargets],
  );

  return {
    resource,
    bindingError,
    rows,
    total,
    hasMore,
    summary,
    loading: queryLoading && !bindingError,
    error,
    queryError: queryFailure,
    query,
    resolvedQuery,
    setQuery,
    changePage,
    selectedRowIdentities,
    setSelectedRowIdentities,
    expandedRowIdentities,
    setExpandedRowIdentities,
    reload,
    revalidate,
    isFieldMutationPending,
    executeAction,
    commitField,
    commitRow,
    moveRow,
    drop,
  };
}
