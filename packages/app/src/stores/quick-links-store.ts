import {
  assertPersisted,
  deriveQuickLinkTitle,
  generateId,
  logger,
  normalizeQuickLinkUrl,
  QUICK_LINKS_MAX,
  type QuickLink,
  storageWriteErrorMessage,
} from '@cuewise/shared';
import { getQuickLinks as loadQuickLinks, updateQuickLinks } from '@cuewise/storage';
import { create } from 'zustand';
import { useToastStore } from './toast-store';

const INVALID_URL_MESSAGE = 'Enter a valid website address.';
const SAVE_ERROR_MESSAGE = 'Failed to save quick link. Please try again.';
const REMOVE_ERROR_MESSAGE = 'Failed to remove quick link. Please try again.';
const MISSING_LINK_MESSAGE = 'That quick link was removed in another tab.';
const LOAD_ERROR_MESSAGE = 'Failed to load quick links. Please refresh the page.';

interface QuickLinksStore {
  quickLinks: QuickLink[];
  isLoading: boolean;
  error: string | null;

  // Actions - return false on error, true on success
  initialize: () => Promise<void>;
  addQuickLink: (title: string, url: string) => Promise<boolean>;
  updateQuickLink: (id: string, updates: { title?: string; url?: string }) => Promise<boolean>;
  removeQuickLink: (id: string) => Promise<boolean>;
}

function reportError(set: (partial: Partial<QuickLinksStore>) => void, message: string): false {
  set({ error: message });
  useToastStore.getState().error(message);
  return false;
}

export const useQuickLinksStore = create<QuickLinksStore>((set) => ({
  quickLinks: [],
  isLoading: true,
  error: null,

  initialize: async () => {
    try {
      set({ isLoading: true, error: null });
      const links = await loadQuickLinks();
      set({ quickLinks: links, isLoading: false });
    } catch (error) {
      logger.error('Error initializing quick links store', error);
      set({ isLoading: false });
      reportError(set, LOAD_ERROR_MESSAGE);
    }
  },

  addQuickLink: async (title: string, url: string) => {
    const normalizedUrl = normalizeQuickLinkUrl(url);
    if (!normalizedUrl) {
      return reportError(set, INVALID_URL_MESSAGE);
    }

    try {
      const newLink: QuickLink = {
        id: generateId(),
        title: title.trim() || deriveQuickLinkTitle(normalizedUrl),
        url: normalizedUrl,
      };

      const { result, links } = await updateQuickLinks((current) =>
        current.length < QUICK_LINKS_MAX ? [...current, newLink] : current
      );
      assertPersisted(result);
      set({ quickLinks: links, error: null });
      if (!links.includes(newLink)) {
        return reportError(set, `You can pin up to ${QUICK_LINKS_MAX} quick links.`);
      }
      return true;
    } catch (error) {
      logger.error('Error adding quick link', error);
      return reportError(set, storageWriteErrorMessage(error, SAVE_ERROR_MESSAGE));
    }
  },

  updateQuickLink: async (id: string, updates: { title?: string; url?: string }) => {
    const normalizedUrl =
      updates.url === undefined ? undefined : normalizeQuickLinkUrl(updates.url);
    if (normalizedUrl === null) {
      return reportError(set, INVALID_URL_MESSAGE);
    }

    try {
      const { result, links } = await updateQuickLinks((current) =>
        current.map((link) => {
          if (link.id !== id) {
            return link;
          }
          const url = normalizedUrl ?? link.url;
          const title =
            updates.title === undefined
              ? link.title
              : updates.title.trim() || deriveQuickLinkTitle(url);
          return { ...link, title, url };
        })
      );
      assertPersisted(result);
      set({ quickLinks: links, error: null });
      if (!links.some((link) => link.id === id)) {
        return reportError(set, MISSING_LINK_MESSAGE);
      }
      return true;
    } catch (error) {
      logger.error('Error updating quick link', error);
      return reportError(set, storageWriteErrorMessage(error, SAVE_ERROR_MESSAGE));
    }
  },

  removeQuickLink: async (id: string) => {
    try {
      const { result, links } = await updateQuickLinks((current) =>
        current.filter((link) => link.id !== id)
      );
      assertPersisted(result);
      set({ quickLinks: links, error: null });
      return true;
    } catch (error) {
      logger.error('Error removing quick link', error);
      return reportError(set, storageWriteErrorMessage(error, REMOVE_ERROR_MESSAGE));
    }
  },
}));
