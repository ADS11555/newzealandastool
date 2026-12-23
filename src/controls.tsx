import { useId, type ReactNode } from "react";

export function Segmented<T extends string>({ label, options, value, onChange, disabled }: {
  label: string; options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; disabled?: string;
}) {
  const name = useId();
  return (
    <fieldset className="field">
      <legend className="label">{label}</legend>
      <div className="segmented">
        {disabled
          ? <span className="segment-empty">{disabled}</span>
          : options.map((o) => (
            <label key={o.value} className="segment">
              <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
              <span>{o.label}</span>
            </label>
          ))}
      </div>
    </fieldset>
  );
}

export function TextField({ label, value, onChange, unit, placeholder, numeric = true, invalid, maxLength = 7 }: {
  label: string; value: string; onChange: (v: string) => void; unit?: string; placeholder?: string;
  numeric?: boolean; invalid?: boolean; maxLength?: number;
}) {
  const id = useId();
  return (
    <div className="field">
      <label className="label" htmlFor={id}>{label}</label>
      <div className={`box${invalid ? " invalid" : ""}`}>
        <input
          id={id} type="text" inputMode={numeric ? "decimal" : "text"} value={value} placeholder={placeholder}
          autoComplete="off" spellCheck={false} maxLength={maxLength} aria-invalid={invalid || undefined}
          onChange={(e) => onChange(e.target.value)} onFocus={(e) => e.target.select()}
        />
        {unit && <span className="box-unit">{unit}</span>}
      </div>
    </div>
  );
}

export function Select({ label, value, onChange, children, hideLabel }: {
  label: string; value: string; onChange: (v: string) => void; children: ReactNode; hideLabel?: boolean;
}) {
  const id = useId();
  return (
    <div className="field">
      <label className={hideLabel ? "sr-only" : "label"} htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>
    </div>
  );
}
