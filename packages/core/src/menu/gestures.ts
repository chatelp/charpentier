import type { KeyboardEvent, MouseEvent as ReactMouseEvent } from 'react';
import type { MenuAnchor } from './thing-menu';

/** The key that opens the menu of the line that has the focus, shown on its « ⋯ ». */
export const MENU_KEY = 'm';

/** Below this width the menu is a phone's (docs/DESIGN.md §4.7 « Sur un téléphone »). */
export const PHONE = '(width < 600px)';

export interface MenuPointer {
  readonly x: number;
  readonly y: number;
}

/** `M`, or `⇧F10` (the menu key of Linux and Windows): the menu of the line that has the focus. */
export function isMenuKey(event: KeyboardEvent): boolean {
  if (event.key === 'F10') return event.shiftKey;
  return event.key.toLowerCase() === MENU_KEY && !event.metaKey && !event.ctrlKey && !event.altKey;
}

/**
 * A right click (Ctrl-click on a Mac) opens the thing's menu at the pointer, never the
 * browser's; the menu key of a keyboard opens it under the « ⋯ », as `M` does.
 */
export function menuGesture(event: ReactMouseEvent, open: (pointer?: MenuPointer) => void): void {
  event.preventDefault();
  event.stopPropagation();
  const byPointer = event.button === 2 || event.ctrlKey;
  open(byPointer ? { x: event.clientX, y: event.clientY } : undefined);
}

/** Where a thing's menu opens: at the pointer, else under the « ⋯ » of its line. */
export function menuAnchor(
  line: ParentNode | null | undefined,
  pointer?: MenuPointer,
): MenuAnchor | null {
  if (pointer) return { kind: 'point', ...pointer };
  const element = line?.querySelector<HTMLElement>('.ch-more');
  return element ? { kind: 'button', element } : null;
}

/** How long a finger stays to make a right click, and how far it may slip meanwhile. */
const PRESS_MS = 550;
const SLIP = 10;

/**
 * On a phone, a long press on a thing's line is its right click (docs/DESIGN.md §4.7): where
 * the browser makes a `contextmenu` of it (Android) nothing is added, where it does not (iOS)
 * one is sent to what is under the finger.
 */
export function longPress(line: HTMLElement): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let from: MenuPointer | null = null;
  const forget = () => {
    clearTimeout(timer);
    from = null;
  };
  const down = (event: PointerEvent) => {
    forget();
    const target = event.target;
    if (event.pointerType !== 'touch' || !event.isPrimary || !(target instanceof Element)) return;
    if (!window.matchMedia(PHONE).matches || target.closest('.ch-more, input, textarea')) return;
    const at = { x: event.clientX, y: event.clientY };
    from = at;
    timer = setTimeout(() => {
      forget();
      // The finger, as it leaves, presses on nothing: the menu that opened stays open.
      const spend = (end: Event) => end.preventDefault();
      window.addEventListener('touchend', spend, { capture: true, once: true, passive: false });
      // (Never seen to leave, and a finger is there again: that one is another press.)
      window.addEventListener(
        'touchstart',
        () => window.removeEventListener('touchend', spend, true),
        { capture: true, once: true },
      );
      target.dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          button: 2,
          clientX: at.x,
          clientY: at.y,
        }),
      );
    }, PRESS_MS);
  };
  const move = (event: PointerEvent) => {
    if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > SLIP) forget();
  };
  line.addEventListener('pointerdown', down, true);
  line.addEventListener('pointermove', move, true);
  line.addEventListener('pointerup', forget, true);
  line.addEventListener('pointercancel', forget, true);
  // The browser's own: nothing more to send.
  line.addEventListener('contextmenu', forget, true);
  return () => {
    forget();
    line.removeEventListener('pointerdown', down, true);
    line.removeEventListener('pointermove', move, true);
    line.removeEventListener('pointerup', forget, true);
    line.removeEventListener('pointercancel', forget, true);
    line.removeEventListener('contextmenu', forget, true);
  };
}
