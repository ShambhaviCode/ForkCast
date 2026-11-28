const env = import.meta.env;

function read(key: string): string {
  const v = (env as Record<string, unknown>)[key];
  return typeof v === 'string' ? v.trim() : '';
}

export const ENVIRONMENT_ID = read('VITE_FLAGSMITH_ENVIRONMENT_ID');
export const API_URL = read('VITE_FLAGSMITH_API_URL') || undefined;
export const FLAG_KEY = read('VITE_FLAGSMITH_FLAG_KEY') || 'signup_form_variant';
export const EXPERIMENTS_ENABLED = read('VITE_FLAGSMITH_EXPERIMENTS') === 'true';

/** Live mode = a Flagsmith environment key is configured. Otherwise the app runs in labelled demo mode. */
export const IS_LIVE = ENVIRONMENT_ID.length > 0;

export const CONVERSION_EVENT = 'signup_completed';
/** Guardrail metric: a submit attempt that failed validation. It should not increase. */
export const GUARDRAIL_EVENT = 'signup_error';

export function maskKey(key: string): string {
  if (!key) return '';
  return key.length <= 6 ? '••••' : `${key.slice(0, 3)}…${key.slice(-4)}`;
}
