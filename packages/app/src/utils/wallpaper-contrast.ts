import profiles from './wallpaper-contrast.json';

type Profile = (typeof profiles)[keyof typeof profiles];
const byPath: Record<string, Profile | undefined> = profiles;

export function getWallpaperProfile(url: string | null) {
  if (!url?.startsWith('https://')) {
    return undefined;
  }
  const image = new URL(url);
  if (
    image.origin === 'https://assets.cuewise.app' ||
    (image.origin === 'https://images.unsplash.com' &&
      image.search === '?w=1920&h=1080&fit=crop&auto=format')
  ) {
    return byPath[image.pathname];
  }
  return undefined;
}

export type GoalContrast = 'plain' | 'soft' | 'medium' | 'strong';

export function chooseGoalContrast(
  profile: Profile,
  rect: DOMRect,
  width: number,
  height: number
): GoalContrast {
  if (width <= 0 || height <= 0 || rect.width <= 0 || rect.height <= 0) {
    return 'medium';
  }
  const scale = Math.max(width / profile.width, height / profile.height);
  const renderedWidth = profile.width * scale;
  const renderedHeight = profile.height * scale;
  const left = (width - renderedWidth) / 2;
  const top = (height - renderedHeight) / 2;
  const column = (x: number) =>
    Math.max(0, Math.min(15, Math.floor(((x - left) * 16) / renderedWidth)));
  const row = (y: number) => Math.max(0, Math.min(8, Math.floor(((y - top) * 9) / renderedHeight)));
  let strength = 0;
  for (let y = row(rect.top); y <= row(rect.bottom); y++) {
    for (let x = column(rect.left); x <= column(rect.right); x++) {
      const cell = Number(profile.cells[y * 16 + x]);
      strength = Math.max(strength, cell);
    }
  }
  return (['plain', 'soft', 'medium', 'strong'] as const)[strength];
}
