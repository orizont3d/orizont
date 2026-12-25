// The dialogs' keyboard contract (WCAG): the focus goes to the close button when a dialog opens and back to where it
// was when it closes; Escape closes it; a dialog can listen to more keys (the sky's arrows).
import { useEffect, useRef, type RefObject } from 'react';

/** The dialogs open now, the last one on top. */
const open: object[] = [];

export function useDialog(close: RefObject<HTMLElement | null>, onClose: () => void, onKey?: (e: KeyboardEvent) => void) {
  // onClose and the extra keys may be new functions on every render (an inline arrow in App): the listener reads the
  // latest through refs, so the focus is set once when the dialog opens, not again on every render of the app.
  const handlers = useRef({ onClose, onKey });
  useEffect(() => { handlers.current = { onClose, onKey }; });
  useEffect(() => {
    // Dialogs opened over one another: Escape and Tab belong to the top one only.
    const token = {};
    open.push(token);
    const top = () => open[open.length - 1] === token;
    const before = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (!top()) return;
      if (e.key === 'Escape') handlers.current.onClose();
      // Tab stays inside the modal dialog (from the last control to the first and back).
      if (e.key === 'Tab') trapTab(e, close.current?.closest<HTMLElement>('[role="dialog"]') ?? null);
      handlers.current.onKey?.(e);
    };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); open.splice(open.indexOf(token), 1); before?.focus?.(); };
  }, [close]);
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keeps Tab focus inside `dialog`: past the last control back to the first, before the first to the last. */
export function trapTab(e: Pick<KeyboardEvent, 'shiftKey' | 'preventDefault'>, dialog: HTMLElement | null, active: Element | null = document.activeElement) {
  if (!dialog) return;
  const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === active);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  const inside = !!active && dialog.contains(active);
  if (e.shiftKey && (active === first || !inside)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (active === last || !inside)) { e.preventDefault(); first.focus(); }
}
