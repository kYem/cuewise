import { useCallback, useRef, useState } from 'react';

/** Whether a scrolled list hides rows below, so it can fade its bottom edge. */
export function useMoreBelow() {
  const listRef = useRef<HTMLDivElement | null>(null);
  const [moreBelow, setMoreBelow] = useState(false);
  const measure = useCallback(() => {
    const list = listRef.current;
    setMoreBelow(list !== null && list.scrollTop + list.clientHeight < list.scrollHeight - 1);
  }, []);
  const contentRef = useCallback(
    (content: HTMLDivElement | null) => {
      if (content === null) {
        return;
      }
      const observer = new ResizeObserver(measure);
      observer.observe(content);
      if (content.parentElement !== null) {
        observer.observe(content.parentElement);
      }
      return () => observer.disconnect();
    },
    [measure]
  );
  return { listRef, contentRef, moreBelow, measure };
}
