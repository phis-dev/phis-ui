"use client";

import type { ComponentType } from "react";

import { PhiSecretInstancePicker } from "../controls/phi-secret-instance-picker-control";
import { readPhiSecretInstanceFormLabels } from "../secrets/secret-instance-labels";
import type { PhiFormFieldProviderProps } from "./form-provider-registry";
import { readPhiSecretInstanceFieldConfig, readPhiSecretInstanceFieldValue } from "./secret-instance-field";

/**
 * The `secret-instance` field: one operator-managed credential of the Form's Add-on, chosen with
 * `PhiSecretInstancePicker` -- listed from Core, created in Core's dialog -- and stored as its id. The
 * Add-on is the Form's own Module's (`addonId`); the field's config names only the kind. Loaded where one
 * is drawn: the picker brings the dialog and the form behind it.
 */
export const PhiSecretInstanceFormControl: ComponentType<PhiFormFieldProviderProps> = ({
  id, field, value, onChange, disabled, readOnly, size, labels, getPopupContainer, addonId,
}) => (
  <PhiSecretInstancePicker
    id={id}
    size={size}
    addonId={addonId}
    kind={readPhiSecretInstanceFieldConfig(field).kind}
    value={readPhiSecretInstanceFieldValue(value)}
    disabled={disabled || readOnly}
    getPopupContainer={getPopupContainer}
    labels={readPhiSecretInstanceFormLabels(labels)}
    onChange={(next) => onChange?.(next)}
  />
);
