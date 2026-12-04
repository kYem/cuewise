import { type RefObject, useEffect, useEffectEvent } from 'react';

type ElementRef = RefObject<Element | null>;

/**
 * Calls `onClickOutside` on a document mousedown that lands in none of `refs`,
 * blurring focus inside them first.
 */
export function useClickOutside(
  refs: ElementRef | readonly ElementRef[],
  onClickOutside: () => void,
  enabled = true
): void {
  const handleMouseDown = useEffectEvent((event: MouseEvent) => {
    const target = event.target as Node;
    const list = Array.isArray(refs) ? refs : [refs];
    if (list.some((ref) => ref.current?.contains(target))) {
      return;
    }
    // Closing can unmount the focused field before the browser moves focus, losing its onBlur save.
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && list.some((ref) => ref.current?.contains(focused))) {
      focused.blur();
    }
    onClickOutside();
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [enabled]);
}
