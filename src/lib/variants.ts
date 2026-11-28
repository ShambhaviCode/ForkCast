export type VariantId = 'six_field' | 'three_field';

export interface FieldDef {
  id: string;
  label: string;
  type: 'text' | 'email' | 'password' | 'select';
  placeholder?: string;
  options?: string[];
  autoComplete?: string;
  /** Relative friction used ONLY by the simulator's behaviour model. */
  friction: number;
}

export interface Variant {
  id: VariantId;
  letter: 'A' | 'B';
  name: string;
  role: 'control' | 'treatment';
  fields: FieldDef[];
}

const NAME: FieldDef = { id: 'name', label: 'Full name', type: 'text', placeholder: 'Ada Lovelace', autoComplete: 'name', friction: 0.9 };
const EMAIL: FieldDef = { id: 'email', label: 'Work email', type: 'email', placeholder: 'ada@company.dev', autoComplete: 'email', friction: 1 };
const PASSWORD: FieldDef = { id: 'password', label: 'Password', type: 'password', placeholder: 'At least 8 characters', autoComplete: 'new-password', friction: 1.15 };

export const VARIANTS: Record<VariantId, Variant> = {
  six_field: {
    id: 'six_field',
    letter: 'A',
    name: 'Six-field signup',
    role: 'control',
    fields: [
      NAME,
      EMAIL,
      PASSWORD,
      { id: 'company', label: 'Company', type: 'text', placeholder: 'Analytical Engines Ltd', autoComplete: 'organization', friction: 1.1 },
      { id: 'role', label: 'Role', type: 'select', options: ['Engineer', 'Product manager', 'Designer', 'Founder', 'Other'], friction: 1 },
      { id: 'team', label: 'Team size', type: 'select', options: ['Just me', '2–10', '11–50', '51–200', '200+'], friction: 0.95 },
    ],
  },
  three_field: {
    id: 'three_field',
    letter: 'B',
    name: 'Three-field signup',
    role: 'treatment',
    fields: [NAME, EMAIL, PASSWORD],
  },
};

export const CONTROL: VariantId = 'six_field';
export const VARIANT_IDS: VariantId[] = ['six_field', 'three_field'];

/** Map a raw Flagsmith flag value to a variant. Returns null for values we do not recognise. */
export function parseVariant(raw: unknown): VariantId | null {
  if (raw === null || raw === undefined) return null;
  const v = String(raw).trim().toLowerCase();
  if (v === 'three_field' || v === 'three' || v === '3' || v === 'b') return 'three_field';
  if (v === 'six_field' || v === 'six' || v === '6' || v === 'a') return 'six_field';
  return null;
}

export type ResolveReason = 'flag-value' | 'flag-disabled' | 'flag-missing' | 'unknown-value' | 'demo-hash' | 'error';

/**
 * Decide which variant to render from the flag state Flagsmith returned.
 * A disabled flag acts as a kill switch: everyone sees the control.
 */
export function resolveVariant(exists: boolean, enabled: boolean, raw: unknown): { variant: VariantId; reason: ResolveReason } {
  if (!exists) return { variant: CONTROL, reason: 'flag-missing' };
  if (!enabled) return { variant: CONTROL, reason: 'flag-disabled' };
  const parsed = parseVariant(raw);
  if (!parsed) return { variant: CONTROL, reason: 'unknown-value' };
  return { variant: parsed, reason: 'flag-value' };
}

export const REASON_TEXT: Record<ResolveReason, string> = {
  'flag-value': 'Value served by Flagsmith for this identity',
  'flag-disabled': 'Flag is disabled in Flagsmith, so everyone gets the control',
  'flag-missing': 'Flag not found in this Flagsmith environment, so the control is shown',
  'unknown-value': 'Flagsmith returned an unrecognised value, so the control is shown',
  'demo-hash': 'Demo mode: assigned by a local hash, not by Flagsmith',
  error: 'Flagsmith request failed, so the control is shown',
};
