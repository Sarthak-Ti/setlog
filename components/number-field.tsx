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
    sent = useRef(value),
    /** From focus until you type or tap again. Typing then replaces the whole number. */
    fresh = useRef(false),
    input = useRef<HTMLInputElement>(null),
    focused = text !== null;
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
  // Safari places the cursor just after the tap, which would drop the selection.
  useEffect(() => {
    if (!focused) return;
    const reselect = () => {
      const field = input.current;
      if (fresh.current && field && field.selectionStart === field.selectionEnd) field.select();
    };
    document.addEventListener('selectionchange', reselect);
    return () => document.removeEventListener('selectionchange', reselect);
  }, [focused]);
  return (
    <input
      {...props}
      ref={input}
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      autoComplete="off"
      enterKeyHint="done"
      value={text ?? show(value)}
      onFocus={e => {
        sent.current = value;
        setText(show(value));
        fresh.current = true;
        e.currentTarget.select();
      }}
      onPointerDown={() => {
        // This comes before focus on the first tap, so only a second one places the cursor.
        fresh.current = false;
      }}
      onChange={e => {
        fresh.current = false;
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
        const edits = e.key === 'Backspace' || (e.key.length === 1 && !e.ctrlKey && !e.metaKey);
        if (fresh.current && edits) e.currentTarget.select();
        fresh.current = false;
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  );
}
