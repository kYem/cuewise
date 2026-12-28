import clips from './scene-clips.json' with { type: 'json' };
import { PHOTOS, SCENE_PHOTOS, type SceneName } from './scene-photos';

export interface Scene {
  clip: SceneName;
  /** What the clip shows, for visitors who can't see it. */
  shows: string;
  title: string;
  text: string;
  /** Puts the words above the screen, for a clip whose action is at the bottom. */
  textAt?: 'top';
}

/** A page's first scene takes its words from the page's headline. */
export interface OpeningScene extends Pick<Scene, 'clip' | 'shows' | 'textAt'> {
  /** Starts the clip below the site's navigation, for a clip that uses the app's own top bar. */
  belowNav?: true;
}

export interface SceneClip {
  wide: string;
  phone: string;
  poster: string;
  phonePoster: string;
  /** The timer's floating window, shown over the scene once it has popped out. */
  inset?: { src: string; poster: string };
}

export function sceneClip(name: SceneName): SceneClip {
  const clip = (clips as Partial<Record<SceneName, SceneClip>>)[name];
  if (clip === undefined) {
    throw new Error(`No clip for the scene "${name}". Record it: pnpm demo:scene-clips ${name}`);
  }
  return clip;
}

export function sceneCredit(name: SceneName) {
  const { by, user } = PHOTOS[SCENE_PHOTOS[name]];
  return { by, href: `https://unsplash.com/@${user}` };
}
