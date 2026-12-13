import {
  type MouseEvent as ReactMouseEvent,
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
} from 'react';

type ElementRef = RefObject<Element | null>;

/**
 * Calls `onClickOutside` on a document mousedown that lands in none of `refs`,
 * blurring focus inside them first. Spread the returned `onMouseDownCapture` on a
 * container to also count presses in portals rendered from inside it.
 */
export function useClickOutside(
  refs: ElementRef | readonly ElementRef[],
  onClickOutside: () => void,
  enabled = true
): { onMouseDownCapture: (event: ReactMouseEvent) => void } {
  const pressFromInsideTree = useRef<Event | null>(null);

  const handleMouseDown = useEffectEvent((event: MouseEvent) => {
    if (pressFromInsideTree.current === event) {
      return;
    }
    const list = Array.isArray(refs) ? refs : [refs];
    const isInside = (node: Node) => list.some((ref) => ref.current?.contains(node));
    if (isInside(event.target as Node)) {
      return;
    }
    // Closing can unmount the focused field before the browser moves focus, losing its onBlur save.
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && isInside(focused)) {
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

  return {
    onMouseDownCapture: (event) => {
      pressFromInsideTree.current = event.nativeEvent;
    },
  };
}
