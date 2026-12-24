import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max' | 'type'> & {
  value: number | null;
  min?: number;
  max?: number;
  integer?: boolean;
  required?: boolean;
  holdEmpty?: boolean;
  onChange: (value: number | null) => void;
};
/**
 * A number input that never rewrites what you are typing. The field can be empty
 * while focused; `required` fields restore their last value when you leave.
 * `holdEmpty` waits until you leave before reporting an empty field.
 */
export default function NumberField({
  value,
  onChange,
  min = 0,
  max = 10000,
  integer = false,
  required = false,
  holdEmpty = false,
  ...props
}: Props) {
  const [text, setText] = useState<string | null>(null),
    sent = useRef(value);
  const show = (v: number | null) => (v === null ? '' : String(v));
  const send = (v: number | null) => {
    sent.current = v;
    if (v !== value) onChange(v);
  };
  // Follow outside changes, such as the +/- buttons, while the field keeps focus.
  useEffect(() => {
    if (value !== sent.current) {
      sent.current = value;
      setText(t => (t === null ? null : show(value)));
    }
  }, [value]);
  return (
    <input
      {...props}
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      autoComplete="off"
      enterKeyHint="done"
      value={text ?? show(value)}
      onFocus={e => {
        sent.current = value;
        setText(show(value));
        const input = e.currentTarget;
        requestAnimationFrame(() => {
          if (document.activeElement === input) input.select();
        });
      }}
      onChange={e => {
        const next = e.target.value.replace(',', '.').trim();
        if (!(integer ? /^\d*$/ : /^\d*\.?\d*$/).test(next)) return;
        const n = Number(next);
        if (next !== '' && next !== '.' && n > max) {
          setText(String(max));
          send(max);
          return;
        }
        setText(next);
        if (next === '' || next === '.' || n < min) {
          if (!required && !holdEmpty) send(null);
        } else send(n);
      }}
      onBlur={() => {
        if (!required && holdEmpty && text !== null && (text === '' || text === '.' || Number(text) < min)) send(null);
        setText(null);
      }}
      onKeyDown={e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  );
}
