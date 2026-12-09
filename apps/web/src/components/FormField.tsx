import { type InputHTMLAttributes, useId } from 'react';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  error?: string;
  hint?: string;
}

/** Bidang isian berlabel; galat diumumkan lewat aria-describedby dan teks (bukan warna saja). */
export function FormField({ label, error, hint, className, ...input }: Props) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-slate-900">
        {label}
        {input.required && <span aria-hidden="true"> *</span>}
      </label>
      {hint && (
        <p id={hintId} className="text-xs text-slate-600">
          {hint}
        </p>
      )}
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
        className={`min-h-11 rounded border px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-blue-700 ${
          error ? 'border-red-700' : 'border-slate-400'
        } ${className ?? ''}`}
        {...input}
      />
      {error && (
        <p id={errorId} className="text-sm text-red-800">
          Galat: {error}
        </p>
      )}
    </div>
  );
}
