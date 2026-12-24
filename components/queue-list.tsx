import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, Eye, GripVertical, Play, Repeat2, Trash2 } from 'lucide-react';
import { ActionSheet, KindTile } from './kit';
import { type QueueItem, type Template, move } from '@/lib/workouts';
import { dragTarget, shiftedRow, swipeOutcome } from '@/lib/queue-gestures';

type Lift = {
  id: string;
  from: number;
  over: number;
  dy: number;
  startY: number;
  scrollY: number;
  centers: number[];
  space: number;
  top: number;
  left: number;
  width: number;
  height: number;
  viewportY: number;
};
type Swipe = { id: string; x: number; moving: boolean };
export default function QueueList({
  items,
  templates,
  currentId,
  activeId,
  onReorder,
  onRemove,
  onRepeat,
  onChoose,
  onPreview,
}: {
  items: QueueItem[];
  templates: Template[];
  currentId: string | null;
  activeId: string | null;
  onReorder: (items: QueueItem[]) => void;
  onRemove: (id: string) => void;
  onRepeat: (id: string) => void;
  onChoose: (id: string) => void;
  onPreview: (id: string) => void;
}) {
  const [lift, setLift] = useState<Lift | null>(null),
    [swipe, setSwipe] = useState<Swipe | null>(null),
    [announcement, setAnnouncement] = useState(''),
    [menu, setMenu] = useState<string | null>(null);
  const slots = useRef(new Map<string, HTMLDivElement>()),
    liveLift = useRef<Lift | null>(null),
    hold = useRef<ReturnType<typeof setTimeout> | null>(null),
    raf = useRef(0),
    pointerY = useRef(0),
    itemsRef = useRef(items),
    blockedClick = useRef(0);
  const touch = useRef<{
    id: string;
    pointerId: number;
    x: number;
    y: number;
    origin: number;
    offset: number;
    locked: boolean;
  } | null>(null);
  itemsRef.current = items;
  const pinned = !!activeId && items[0]?.id === activeId;
  const cancelHold = () => {
    if (hold.current) {
      clearTimeout(hold.current);
      hold.current = null;
    }
  };
  const clearDrag = () => {
    cancelHold();
    cancelAnimationFrame(raf.current);
    liveLift.current = null;
    setLift(null);
  };
  useEffect(
    () => () => {
      if (hold.current) clearTimeout(hold.current);
      cancelAnimationFrame(raf.current);
    },
    [],
  );
  const signature = items.map(q => q.id).join('|');
  useEffect(() => {
    cancelHold();
    cancelAnimationFrame(raf.current);
    liveLift.current = null;
    setLift(null);
    touch.current = null;
    setSwipe(null);
  }, [signature]);
  const name = (id: string) =>
    templates.find(t => t.id === itemsRef.current.find(q => q.id === id)?.templateId)?.name ?? 'Workout';
  const updateDrag = () => {
    const d = liveLift.current;
    if (!d) return;
    const dy = pointerY.current - d.startY + window.scrollY - d.scrollY;
    const over = dragTarget(d.centers, d.centers[d.from] + dy, pinned ? 1 : 0);
    const next = { ...d, dy, over, viewportY: d.top + pointerY.current - d.startY };
    liveLift.current = next;
    setLift(next);
  };
  const scrollFrame = () => {
    if (!liveLift.current) return;
    const y = pointerY.current,
      top = 76,
      bottom = window.innerHeight - 100;
    const speed = y < top ? -Math.min(13, (top - y) / 5) : y > bottom ? Math.min(13, (y - bottom) / 5) : 0;
    if (speed) window.scrollBy(0, speed);
    updateDrag();
    raf.current = requestAnimationFrame(scrollFrame);
  };
  const beginHold = (event: ReactPointerEvent<HTMLButtonElement>, item: QueueItem, index: number) => {
    if (item.id === activeId || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    cancelHold();
    setSwipe(null);
    touch.current = null;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerY.current = event.clientY;
    const startY = event.clientY;
    hold.current = setTimeout(() => {
      hold.current = null;
      const list = itemsRef.current,
        rects = list.map(q => slots.current.get(q.id)?.getBoundingClientRect());
      if (!rects[index] || rects.some(r => !r)) return;
      const centers = rects.map(r => r!.top + r!.height / 2),
        space = rects[index]!.height + 8;
      const next: Lift = {
        id: item.id,
        from: index,
        over: index,
        dy: 0,
        startY,
        scrollY: window.scrollY,
        centers,
        space,
        top: rects[index]!.top,
        left: rects[index]!.left,
        width: rects[index]!.width,
        height: rects[index]!.height,
        viewportY: rects[index]!.top,
      };
      liveLift.current = next;
      setLift(next);
      setAnnouncement(`${name(item.id)} picked up. Drag to a new position.`);
      raf.current = requestAnimationFrame(scrollFrame);
    }, 180);
  };
  const endDrag = (commit: boolean) => {
    const d = liveLift.current;
    clearDrag();
    if (d) {
      blockedClick.current = Date.now() + 300;
      if (commit && d.over !== d.from) {
        onReorder(move(itemsRef.current, d.from, d.over));
        setAnnouncement(`${name(d.id)} moved to position ${d.over + 1}.`);
      } else setAnnouncement('Reorder cancelled.');
    }
  };
  const startSwipe = (event: ReactPointerEvent<HTMLDivElement>, item: QueueItem) => {
    if (
      liveLift.current ||
      !event.isPrimary ||
      event.button !== 0 ||
      (event.target as HTMLElement).closest('.queue-drag-handle')
    )
      return;
    const origin = swipe?.id === item.id ? swipe.x : 0;
    touch.current = {
      id: item.id,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      origin,
      offset: origin,
      locked: false,
    };
    setSwipe({ id: item.id, x: origin, moving: false });
  };
  const moveSwipe = (event: ReactPointerEvent<HTMLDivElement>) => {
    const t = touch.current;
    if (!t || t.pointerId !== event.pointerId) return;
    const dx = event.clientX - t.x,
      dy = event.clientY - t.y;
    if (!t.locked) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
        touch.current = null;
        setSwipe(null);
        return;
      }
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      t.locked = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    event.preventDefault();
    const width = event.currentTarget.clientWidth;
    t.offset = Math.min(0, Math.max(-width, t.origin + dx));
    setSwipe({ id: t.id, x: t.offset, moving: true });
  };
  const endSwipe = (event: ReactPointerEvent<HTMLDivElement>, cancel = false) => {
    const t = touch.current;
    if (!t || t.pointerId !== event.pointerId) return;
    touch.current = null;
    if (cancel) {
      setSwipe(null);
      return;
    }
    if (!t.locked) {
      if (t.origin) {
        blockedClick.current = Date.now() + 300;
        setSwipe(null);
      }
      return;
    }
    blockedClick.current = Date.now() + 300;
    const action = swipeOutcome(t.offset, event.currentTarget.clientWidth);
    if (action === 'remove') {
      setSwipe(null);
      onRemove(t.id);
    } else setSwipe(action === 'reveal' ? { id: t.id, x: -92, moving: false } : null);
  };
  const liftedTemplate = lift ? templates.find(t => t.id === items.find(q => q.id === lift.id)?.templateId) : null;
  const label = (template: Template, active: boolean, current: boolean) => (
    <>
      <KindTile kind={template.kind} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="font-semibold truncate">{template.name}</span>
          {current && <span className="badge">{active ? 'In progress' : 'Next'}</span>}
        </span>
        <span className="hint block truncate">{template.focus}</span>
      </span>
    </>
  );
  const menuAt = items.findIndex(q => q.id === menu),
    menuItem = items[menuAt],
    menuActive = !!menuItem && menuItem.id === activeId,
    menuCurrent = !!menuItem && menuItem.id === currentId;
  return (
    <div className="queue-direct" aria-label="Current cycle">
      <p id="queue-gesture-help" className="sr-only">
        Hold the handle to drag. With the handle focused, use up and down arrow keys to reorder. Swipe a row left to
        remove, or press it for more options.
      </p>
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
      {items.map((item, index) => {
        const template = templates.find(t => t.id === item.templateId)!,
          active = item.id === activeId,
          current = item.id === currentId,
          dragging = lift?.id === item.id;
        const x = swipe?.id === item.id ? swipe.x : 0,
          swiping = swipe?.id === item.id && swipe.moving;
        const shift = lift && !dragging ? shiftedRow(index, lift.from, lift.over, lift.space) : 0;
        return (
          <div
            key={item.id}
            ref={el => {
              if (el) slots.current.set(item.id, el);
              else slots.current.delete(item.id);
            }}
            className={`queue-slot ${dragging ? 'drag-origin' : ''}`}
            style={{ transform: shift ? `translateY(${shift}px)` : undefined, zIndex: dragging ? 0 : 1 }}
          >
            <div className="queue-swipe-shell" style={{ opacity: dragging ? 0 : undefined }}>
              <div className={`queue-remove-underlay ${x < -150 ? 'swipe-commit' : ''}`} aria-hidden={x === 0}>
                <button
                  className="queue-remove-button"
                  tabIndex={x < 0 ? 0 : -1}
                  aria-label={`Remove ${template.name} from this cycle`}
                  onClick={() => {
                    setSwipe(null);
                    onRemove(item.id);
                  }}
                >
                  <Trash2 size={19} />
                  <span>Remove</span>
                </button>
              </div>
              <div
                className="queue-surface"
                style={{ transform: `translateX(${x}px)`, transition: swiping ? 'none' : undefined }}
                onPointerDown={e => startSwipe(e, item)}
                onPointerMove={moveSwipe}
                onPointerUp={e => endSwipe(e)}
                onPointerCancel={e => endSwipe(e, true)}
                onClickCapture={e => {
                  if (Date.now() < blockedClick.current) {
                    e.preventDefault();
                    e.stopPropagation();
                  }
                }}
              >
                <button
                  type="button"
                  className="queue-main"
                  aria-haspopup="dialog"
                  aria-label={`${template.name}, position ${index + 1}${current ? (active ? ', in progress' : ', next') : ''}`}
                  onClick={() => setMenu(item.id)}
                >
                  {label(template, active, current)}
                </button>
                <button
                  type="button"
                  className="queue-drag-handle"
                  aria-label={`Reorder ${template.name}`}
                  aria-describedby="queue-gesture-help"
                  disabled={active}
                  title={active ? 'The active workout stays first' : 'Hold and drag to reorder'}
                  onContextMenu={e => e.preventDefault()}
                  onPointerDown={e => beginHold(e, item, index)}
                  onPointerMove={e => {
                    pointerY.current = e.clientY;
                    if (liveLift.current) e.preventDefault();
                  }}
                  onPointerUp={() => endDrag(true)}
                  onPointerCancel={() => endDrag(false)}
                  onLostPointerCapture={() => {
                    if (liveLift.current || hold.current) endDrag(false);
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Escape') {
                      endDrag(false);
                      return;
                    }
                    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                      e.preventDefault();
                      const to = index + (e.key === 'ArrowUp' ? -1 : 1);
                      if (to >= (pinned ? 1 : 0) && to < items.length) {
                        onReorder(move(items, index, to));
                        setAnnouncement(`${template.name} moved to position ${to + 1}.`);
                      }
                    }
                  }}
                >
                  <GripVertical size={20} />
                </button>
              </div>
            </div>
          </div>
        );
      })}
      {lift &&
        liftedTemplate &&
        createPortal(
          <div
            aria-hidden="true"
            className="queue-drag-overlay"
            style={{ top: lift.viewportY, left: lift.left, width: lift.width, height: lift.height }}
          >
            <div className="queue-swipe-shell is-lifted">
              <div className="queue-surface" style={{ minHeight: lift.height }}>
                <div className="queue-main">{label(liftedTemplate, false, lift.id === currentId)}</div>
                <span className="queue-drag-handle">
                  <GripVertical size={20} />
                </span>
              </div>
            </div>
          </div>,
          document.body,
        )}
      {menuItem && (
        <ActionSheet
          title={name(menuItem.id)}
          description={`${menuAt + 1} of ${items.length} in this cycle`}
          onClose={() => setMenu(null)}
          actions={[
            {
              label: menuCurrent ? 'Open workout' : 'Do this today',
              icon: <Play size={20} />,
              run: () => onChoose(menuItem.id),
            },
            ...(menuCurrent ? [] : [{ label: 'Preview', icon: <Eye size={20} />, run: () => onPreview(menuItem.id) }]),
            {
              label: 'Move earlier',
              icon: <ArrowUp size={20} />,
              disabled: menuActive || menuAt === (pinned ? 1 : 0),
              run: () => onReorder(move(items, menuAt, menuAt - 1)),
            },
            {
              label: 'Move later',
              icon: <ArrowDown size={20} />,
              disabled: menuActive || menuAt === items.length - 1,
              run: () => onReorder(move(items, menuAt, menuAt + 1)),
            },
            {
              label: 'Repeat',
              detail: 'Add it again right after this one',
              icon: <Repeat2 size={20} />,
              disabled: items.length >= 100,
              run: () => onRepeat(menuItem.id),
            },
            {
              label: 'Remove from this cycle',
              detail: 'It stays in your plan and saved workouts',
              icon: <Trash2 size={20} />,
              danger: true,
              run: () => onRemove(menuItem.id),
            },
          ]}
        />
      )}
    </div>
  );
}
