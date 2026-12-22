"use client";

import { useFormStatus } from "react-dom";

export function Submit({ children, busy, className = "" }: { children: React.ReactNode; busy: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={`btn btn-main ${className}`} disabled={pending} aria-live="polite">
      {pending ? busy : children}
    </button>
  );
}

export function FormMessage({ error, notice }: { error?: string; notice?: string }) {
  if (error) return <p role="alert" className="border-l-2 border-alert pl-3 text-alert">{error}</p>;
  if (notice) return <p role="status" className="border-l-2 border-green pl-3">{notice}</p>;
  return null;
}

type FieldProps = {
  name: string; label: string; hint?: string; rows?: number; type?: string; defaultValue?: string;
  placeholder?: string; required?: boolean; maxLength?: number; minLength?: number; autoComplete?: string; min?: string;
};

export function Field({ name, label, hint, rows, ...rest }: FieldProps) {
  const props = { id: name, name, className: "field mt-1.5", "aria-describedby": hint ? `${name}-hint` : undefined, ...rest };
  return (
    <div>
      <label htmlFor={name} className="font-medium">{label}</label>
      {hint && <p id={`${name}-hint`} className="small text-muted">{hint}</p>}
      {rows ? <textarea rows={rows} {...props} /> : <input {...props} />}
    </div>
  );
}
