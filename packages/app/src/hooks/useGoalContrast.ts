import { createContext, type RefObject, useContext, useLayoutEffect, useState } from 'react';
import {
  chooseGoalContrast,
  type GoalContrast,
  getWallpaperProfile,
} from '../utils/wallpaper-contrast';

export const GoalWallpaperContext = createContext<string | null>(null);

export function useGoalContrast(form: RefObject<HTMLFormElement | null>, enabled: boolean) {
  const url = useContext(GoalWallpaperContext);
  const [contrast, setContrast] = useState<GoalContrast>('medium');
  useLayoutEffect(() => {
    const element = form.current;
    const profile = enabled && getWallpaperProfile(url);
    if (!element || !profile) {
      setContrast('medium');
      return;
    }

    const measure = () => {
      setContrast(
        chooseGoalContrast(
          profile,
          element.getBoundingClientRect(),
          document.documentElement.clientWidth,
          document.documentElement.clientHeight
        )
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (let parent: Element | null = element; parent; parent = parent.parentElement) {
      observer.observe(parent);
    }
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [url, enabled, form]);
  return contrast;
}
