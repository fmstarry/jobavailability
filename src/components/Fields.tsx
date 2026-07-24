import type { ReactNode } from 'react';

export function NumField(props: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  span2?: boolean;
  title?: string;
}) {
  const { label, value, onChange, step, min, max, unit, span2, title } = props;
  return (
    <div className={`field${span2 ? ' span2' : ''}`} title={title}>
      <label>{label}{unit ? ` (${unit})` : ''}</label>
      <input
        type="number"
        value={Number.isFinite(value) ? value : ''}
        step={step ?? 'any'}
        min={min}
        max={max}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
}

export function SelectField<T extends string>(props: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  span2?: boolean;
}) {
  const { label, value, onChange, options, span2 } = props;
  return (
    <div className={`field${span2 ? ' span2' : ''}`}>
      <label>{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function CheckboxField(props: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  span2?: boolean;
  title?: string;
}) {
  const { label, checked, onChange, span2, title } = props;
  return (
    <div className={`field${span2 ? ' span2' : ''}`} title={title}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ width: 'auto' }} />
        {label}
      </label>
    </div>
  );
}

export function Card(props: { title: string; children: ReactNode; extra?: ReactNode }) {
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3>{props.title}</h3>
        {props.extra}
      </div>
      {props.children}
    </div>
  );
}
