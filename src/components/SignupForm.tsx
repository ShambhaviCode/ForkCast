import { useRef, useState, type FormEvent } from 'react';
import { VARIANTS, type FieldDef, type VariantId } from '../lib/variants';

interface Props {
  variant: VariantId;
  onStart: () => void;
  onFieldDone: (field: string) => void;
  onComplete: () => void;
  /** A submit attempt failed validation (the guardrail metric). */
  onError: () => void;
}

function validate(f: FieldDef, v: string): string | null {
  if (!v.trim()) return `${f.label} is required`;
  if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Enter a valid email';
  if (f.type === 'password' && v.length < 8) return 'Use at least 8 characters';
  return null;
}

export function SignupForm({ variant, onStart, onFieldDone, onComplete, onError }: Props) {
  const fields = VARIANTS[variant].fields;
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const started = useRef(false);
  const done = useRef(new Set<string>());

  const touch = () => {
    if (!started.current) {
      started.current = true;
      onStart();
    }
  };

  const blur = (f: FieldDef) => {
    const err = validate(f, values[f.id] ?? '');
    setErrors((e) => ({ ...e, [f.id]: values[f.id] ? err : null }));
    if (!err && !done.current.has(f.id)) {
      done.current.add(f.id);
      onFieldDone(f.id);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    touch();
    const next: Record<string, string | null> = {};
    let ok = true;
    for (const f of fields) {
      const err = validate(f, values[f.id] ?? '');
      next[f.id] = err;
      if (err) ok = false;
      else if (!done.current.has(f.id)) {
        done.current.add(f.id);
        onFieldDone(f.id);
      }
    }
    setErrors(next);
    if (ok) onComplete();
    else onError();
  };

  return (
    <form className="pf" onSubmit={submit} noValidate>
      <div className={`pf-grid ${fields.length > 3 ? 'pf-grid--two' : ''}`}>
        {fields.map((f) => (
          <label key={f.id} className={`pf-field ${f.type === 'password' || f.type === 'email' ? 'pf-field--wide' : ''}`}>
            <span className="pf-label">{f.label}</span>
            {f.type === 'select' ? (
              <select
                value={values[f.id] ?? ''}
                onFocus={touch}
                onChange={(e) => setValues((v) => ({ ...v, [f.id]: e.target.value }))}
                onBlur={() => blur(f)}
                aria-invalid={!!errors[f.id]}
              >
                <option value="" disabled>
                  Select…
                </option>
                {f.options!.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ) : (
              <input
                type={f.type}
                placeholder={f.placeholder}
                autoComplete={f.autoComplete}
                value={values[f.id] ?? ''}
                onFocus={touch}
                onChange={(e) => setValues((v) => ({ ...v, [f.id]: e.target.value }))}
                onBlur={() => blur(f)}
                aria-invalid={!!errors[f.id]}
              />
            )}
            {errors[f.id] && <span className="pf-error">{errors[f.id]}</span>}
          </label>
        ))}
      </div>
      <button className="pf-submit" type="submit">
        Create account
      </button>
      <p className="pf-fine">Nothing you type leaves this browser. Only the events are recorded.</p>
    </form>
  );
}
