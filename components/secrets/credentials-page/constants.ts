export const PHI_CREDENTIALS_TABLE_RESOURCE_KEY = "instances";

/** The words the Credentials Table Provider says itself, handed over by the page as `source.params`. */
export const PHI_CREDENTIALS_TABLE_PARAM_KEYS = {
  /** Core's refusal of a delete of a bound credential; `%1` is what uses it. */
  deleteBoundText: "deleteBoundText",
  /** The line of Public fields: `%1` is the name, `%2` the value. */
  publicFieldText: "publicFieldText",
} as const;
