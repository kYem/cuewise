import type { Settings } from '@cuewise/shared';

/** Apply a partial patch to settings (instant-save). */
export type SetSettings = (patch: Partial<Settings>) => void;

export interface AccountSection {
  id: string;
  label: string;
  services: readonly string[];
}

/** Props shared by every settings section. */
export interface SettingsSectionProps {
  /** Current settings snapshot from the store. */
  s: Settings;
  /** Persist a change immediately. */
  set: SetSettings;
  /** Active search query; sections/rows hide themselves when they don't match. */
  filter: string;
  /** Reset all settings to defaults (used by Advanced). */
  onReset: () => void;
  /** Open the standalone sounds & playlists panel (used by Sound & music). */
  onOpenSoundsPanel: () => void;
  /** Open another section by id, clearing any search; `service` names what the trip is for. */
  onOpenSection: (id: string, service?: string) => void;
  /** Sections whose services need a Cuewise account, for Account & Sync to name and link. */
  accountSections: readonly AccountSection[];
  /** Set while a row in another section sent the user here; `back` reopens that section. */
  origin?: { name: string; back: () => void };
}
