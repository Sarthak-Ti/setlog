import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Dialog } from 'radix-ui';
import { Activity, Check, ChevronDown, Dumbbell, Minus, Moon, Plus, Search, X } from 'lucide-react';
import { fuzzyMatch } from '@/lib/workouts';

export const KindIcon = ({ kind, size = 18 }: { kind: string; size?: number }) =>
  kind === 'cardio' ? (
    <Activity size={size} />
  ) : kind === 'rest' ? (
    <Moon size={size} />
  ) : kind === 'create' ? (
    <Plus size={size} />
  ) : (
    <Dumbbell size={size} />
  );
export const KindTile = ({ kind }: { kind: string }) => (
  <span className="tile" data-kind={kind}>
    <KindIcon kind={kind} size={19} />
  </span>
);

/** Every popup in the app: slides up from the bottom on phones, centered on larger screens. */
export function Sheet({
  title,
  description,
  onClose,
  children,
  footer,
  tall = false,
}: {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  tall?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null),
    from = useRef<number | null>(null);
  // Keep the sheet above the on-screen keyboard.
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const fit = () =>
      box.current?.style.setProperty(
        '--keyboard',
        `${Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop))}px`,
      );
    fit();
    view.addEventListener('resize', fit);
    view.addEventListener('scroll', fit);
    return () => {
      view.removeEventListener('resize', fit);
      view.removeEventListener('scroll', fit);
    };
  }, []);
  const drag = (y: number | null) => {
    if (box.current) box.current.style.transform = y ? `translateY(${y}px)` : '';
  };
  return (
    <Dialog.Root
      open
      onOpenChange={open => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-overlay" />
        <Dialog.Content
          ref={box}
          tabIndex={-1}
          className={`sheet ${tall ? 'is-tall' : ''}`}
          {...(description ? {} : { 'aria-describedby': undefined })}
          onOpenAutoFocus={e => {
            e.preventDefault();
            const field = box.current?.querySelector<HTMLElement>('[data-autofocus]');
            (field && matchMedia('(hover:hover)').matches ? field : box.current)?.focus();
          }}
          onPointerDownOutside={e => {
            if ((e.target as HTMLElement).closest('[data-sonner-toaster]')) e.preventDefault();
          }}
        >
          <header
            className="sheet-head"
            onPointerDown={e => {
              if (e.pointerType === 'mouse' || (e.target as HTMLElement).closest('button')) return;
              from.current = e.clientY;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={e => {
              if (from.current !== null) drag(Math.max(0, e.clientY - from.current));
            }}
            onPointerUp={e => {
              const far = from.current !== null && e.clientY - from.current > 90;
              from.current = null;
              drag(null);
              if (far) onClose();
            }}
            onPointerCancel={() => {
              from.current = null;
              drag(null);
            }}
          >
            <div className="min-w-0 flex-1">
              <Dialog.Title className="sheet-title">{title}</Dialog.Title>
              {description && <Dialog.Description className="hint mt-1">{description}</Dialog.Description>}
            </div>
            <Dialog.Close className="icon-btn is-filled" aria-label="Close">
              <X size={18} />
            </Dialog.Close>
          </header>
          <div className="sheet-body">{children}</div>
          {footer && <footer className="sheet-foot">{footer}</footer>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** `also` holds other names the item can be found by. */
export type Choice = { id: string; name: string; detail?: string; kind?: string; also?: string[] };
type Create = { label: (name: string) => string; detail?: string; run: (name: string) => void };
/** A tappable list; long ones get a search box. Enter picks the first match. */
export function ChoiceList({
  items,
  value,
  onPick,
  search,
  placeholder = 'Search…',
  create,
  empty = 'No matches.',
}: {
  items: Choice[];
  value?: string;
  onPick: (id: string) => void;
  search?: boolean;
  placeholder?: string;
  create?: Create;
  empty?: string;
}) {
  const [query, setQuery] = useState(''),
    clean = query.trim().replace(/\s+/g, ' ').slice(0, 100),
    searching = search ?? items.length > 8;
  const exact = (name: string) => (name.toLowerCase().includes(clean.toLowerCase()) ? 0 : 1);
  const shown = clean
    ? items
        .filter(i => [i.name, ...(i.also ?? [])].some(n => fuzzyMatch(n, clean)))
        .sort((a, b) => exact(a.name) - exact(b.name))
    : items;
  const canCreate =
    !!create &&
    !!clean &&
    !items.some(i => [i.name, ...(i.also ?? [])].some(n => n.toLowerCase() === clean.toLowerCase()));
  const enter = () => {
    if (shown.length) onPick(shown[0].id);
    else if (canCreate) create!.run(clean);
  };
  return (
    <div className="grid gap-3">
      {searching && (
        <label className="search">
          <Search size={18} />
          <input
            data-autofocus
            aria-label={placeholder.replace('…', '')}
            placeholder={placeholder}
            maxLength={100}
            autoComplete="off"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                enter();
              }
            }}
          />
        </label>
      )}
      <div className="choices">
        {shown.map(i => (
          <button
            type="button"
            key={i.id}
            className="choice"
            aria-pressed={value === undefined ? undefined : value === i.id}
            onClick={() => onPick(i.id)}
          >
            {i.kind && <KindTile kind={i.kind} />}
            <span className="min-w-0 flex-1">
              <span className="block">{i.name}</span>
              {i.detail && <span className="hint block">{i.detail}</span>}
            </span>
            {value === i.id && <Check size={19} className="text-primary" />}
          </button>
        ))}
        {canCreate && (
          <button type="button" className="choice" onClick={() => create!.run(clean)}>
            <KindTile kind="create" />
            <span className="min-w-0 flex-1">
              <span className="block">{create!.label(clean)}</span>
              {create!.detail && <span className="hint block">{create!.detail}</span>}
            </span>
          </button>
        )}
        {!shown.length && !canCreate && <p className="hint p-4 text-center">{empty}</p>}
      </div>
    </div>
  );
}
/** Replaces dropdowns: shows the current value and opens a list. */
export function SelectField({
  label,
  value,
  items,
  onChange,
  placeholder = 'Choose…',
  className = '',
}: {
  label: string;
  value: string;
  items: Choice[];
  onChange: (id: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false),
    current = items.find(i => i.id === value);
  return (
    <>
      <button
        type="button"
        className={`field select-field ${className}`}
        aria-haspopup="dialog"
        aria-label={`${label}: ${current?.name ?? placeholder}`}
        onClick={() => setOpen(true)}
      >
        <span className={`truncate ${current ? '' : 'text-muted-foreground'}`}>{current?.name ?? placeholder}</span>
        <ChevronDown size={17} />
      </button>
      {open && (
        <Sheet title={label} onClose={() => setOpen(false)}>
          <ChoiceList
            items={items}
            value={value}
            onPick={id => {
              setOpen(false);
              onChange(id);
            }}
          />
        </Sheet>
      )}
    </>
  );
}
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; name: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(o => (
        <button type="button" key={o.id} aria-pressed={o.id === value} onClick={() => onChange(o.id)}>
          {o.name}
        </button>
      ))}
    </div>
  );
}
export type Action = {
  label: string;
  icon: ReactNode;
  run: () => void;
  detail?: string;
  disabled?: boolean;
  danger?: boolean;
};
export function ActionSheet({
  title,
  description,
  actions,
  onClose,
}: {
  title: string;
  description?: ReactNode;
  actions: Action[];
  onClose: () => void;
}) {
  return (
    <Sheet title={title} description={description} onClose={onClose}>
      <div className="choices">
        {actions.map(a => (
          <button
            type="button"
            key={a.label}
            className={`choice ${a.danger ? 'is-danger' : ''}`}
            disabled={a.disabled}
            onClick={() => {
              onClose();
              a.run();
            }}
          >
            <span className="choice-icon">{a.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block">{a.label}</span>
              {a.detail && <span className="hint block">{a.detail}</span>}
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
export function Toggle({
  label,
  detail,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="setting">
      <div className="min-w-0 py-2">
        <p id={id}>{label}</p>
        {detail && <p className="hint">{detail}</p>}
      </div>
      <button
        type="button"
        role="switch"
        className="switch"
        aria-checked={checked}
        aria-labelledby={id}
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );
}
/** One control for how many sets, instead of a dropdown plus two buttons. */
export function SetCount({
  count,
  name,
  onChange,
}: {
  count: number;
  name: string;
  onChange: (count: number) => void;
}) {
  return (
    <div className="set-count">
      <button
        type="button"
        aria-label={`Remove a set from ${name}`}
        disabled={count <= 1}
        onClick={() => onChange(count - 1)}
      >
        <Minus size={16} />
      </button>
      <span className="num">
        {count} {count === 1 ? 'set' : 'sets'}
      </span>
      <button
        type="button"
        aria-label={`Add a set to ${name}`}
        disabled={count >= 100}
        onClick={() => onChange(count + 1)}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}
export function PageBar({ title, detail, children }: { title: string; detail?: ReactNode; children?: ReactNode }) {
  return (
    <header className="bar">
      <div className="min-w-0 flex-1">
        <h1>{title}</h1>
        {detail && <p className="hint truncate">{detail}</p>}
      </div>
      {children}
    </header>
  );
}
