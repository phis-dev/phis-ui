/**
 * The words of the credential controls (`PhiSecretInstancePicker`, `PhiSecretInstanceDialog`) and of the
 * Credentials page's dialogs, in English, the source language. A caller hands a translated set over as
 * `labels`; what it leaves out stays English.
 *
 * `%1` and `%2` are filled by `fillPhiSecretInstanceText`. No text here ever carries a value an operator
 * typed: a refusal's sentence comes from Core, which never echoes one.
 */
export type PhiSecretInstanceLabels = {
  /** The picker's placeholder while nothing is chosen. */
  choose: string;
  /** The picker's button beside the select that opens the dialog to create one. */
  newCredential: string;
  loading: string;
  loadFailed: string;
  empty: string;
  /** `%1` is the version. */
  version: string;
  statusActive: string;
  statusWithdrawn: string;
  statusUnused: string;
  /** The picker where its Form says no Add-on. */
  noAddon: string;
  /** The picker where its field names no kind. */
  noKind: string;

  createTitle: string;
  replaceTitle: string;
  fieldLabel: string;
  fieldKind: string;
  /** The empty secret field of a replace, for a secret that is stored. */
  stored: string;
  save: string;
  replaceSave: string;
  cancel: string;
  /** Above the replace form: replacing writes the whole set. */
  replaceNote: string;
  /** Above the replace form where something uses the instance. `%1` is what uses it. */
  replaceAffects: string;
  /** `%1` is the field's label. */
  fieldRequired: string;
  noKinds: string;
  kindsFailed: string;

  /** Core's refusals, by code. */
  errorInvalid: string;
  errorForbidden: string;
  errorNotFound: string;
  errorConflict: string;
  errorConflictBound: string;
  errorConflictWithdrawn: string;
  /** The key of the installation is still of the format before 0.14. */
  errorKeyVersion: string;
  errorUnreadable: string;
  errorNetwork: string;
};

export const PHI_SECRET_INSTANCE_DEFAULT_LABELS: PhiSecretInstanceLabels = {
  choose: "Choose a credential",
  newCredential: "New",
  loading: "Loading credentials…",
  loadFailed: "The credentials could not be loaded.",
  empty: "No credentials yet.",
  version: "version %1",
  statusActive: "Active",
  statusWithdrawn: "Withdrawn",
  statusUnused: "Unused",
  noAddon: "This field is not part of an Add-on, so it has no credentials to offer.",
  noKind: "This field names no kind of credential.",

  createTitle: "New credential",
  replaceTitle: "Replace credential",
  fieldLabel: "Label",
  fieldKind: "Kind",
  stored: "•••••••• stored",
  save: "Save",
  replaceSave: "Replace",
  cancel: "Cancel",
  replaceNote: "Replacing writes the whole set: enter every secret again. An optional field left empty is cleared.",
  replaceAffects: "This changes what uses it from the next call on: %1.",
  fieldRequired: "%1 is required.",
  noKinds: "No Add-on offers a kind of credential you may manage.",
  kindsFailed: "The kinds of credential could not be loaded.",

  errorInvalid: "The credential was refused.",
  errorForbidden: "You may not do this with this credential.",
  errorNotFound: "This credential no longer exists.",
  errorConflict: "The credential is in a state that does not allow this.",
  errorConflictBound: "It is in use by %1. Withdraw it instead, or let the Add-on stop using it first.",
  errorConflictWithdrawn: "It is withdrawn and cannot be replaced. Create a new credential.",
  errorKeyVersion: "The server's encryption key is of the old format. The host operator rotates it with phis secret rotate-key before credentials can be stored.",
  errorUnreadable: "The credential could not be processed.",
  errorNetwork: "The server could not be reached.",
};

/** A text with `%1`, `%2` ... filled. */
export function fillPhiSecretInstanceText(template: string, ...values: readonly string[]): string {
  return values.reduce((text, value, index) => text.replaceAll(`%${index + 1}`, value), template);
}

/** Prefix of a Form's label keys for these words: `secretInstance_choose`. */
const PHI_SECRET_INSTANCE_LABEL_KEY_PREFIX = "secretInstance_";

/**
 * The words a Form's Label Set gives the field, under `secretInstance_<name>`, English where it leaves
 * one out -- as the Media fields read theirs.
 */
export function readPhiSecretInstanceFormLabels(
  labels: Readonly<Record<string, string>> | undefined,
): PhiSecretInstanceLabels {
  const words: Record<string, string> = { ...PHI_SECRET_INSTANCE_DEFAULT_LABELS };
  for (const name of Object.keys(PHI_SECRET_INSTANCE_DEFAULT_LABELS)) {
    const text = labels?.[`${PHI_SECRET_INSTANCE_LABEL_KEY_PREFIX}${name}`];
    if (typeof text === "string" && text !== "") words[name] = text;
  }
  return words as PhiSecretInstanceLabels;
}
