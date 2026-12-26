import {
  type AdvancedAnalytics,
  calculateAdvancedAnalytics,
  calculateInsights,
  EXPORT_FORMAT_VERSION,
  type ExportData,
  exportDailyTrendsCSV,
  exportGoalsCSV,
  exportMonthlyTrendsCSV,
  exportPomodoroSessionsCSV,
  exportWeeklyTrendsCSV,
  type Goal,
  getTodayDateString,
  type HabitDay,
  IMPORT_SECTIONS,
  type ImportCounts,
  type ImportOptions,
  type ImportResult,
  type ImportValidation,
  type InsightsData,
  logger,
  type PomodoroSession,
  type PostureSummary,
  parseImportData,
  prunePostureStats,
  type Quote,
  type Reminder,
  type StorageError,
  summarizePosture,
} from '@cuewise/shared';
import {
  getGoals,
  getGoalsRaw,
  getHabitHistory,
  getPomodoroSessions,
  getPomodoroSessionsRaw,
  getPostureStats,
  getQuotes,
  getQuotesRaw,
  getReminders,
  isCustomQuote,
} from '@cuewise/storage';
import { create } from 'zustand';
import { readBackupExtras, restoreSection } from '../services/backup';
import { downloadFile, readFileAsText } from '../utils/file-utils';
import { splitReminders } from '../utils/reminder-classify';
import { useToastStore } from './toast-store';

const NOTHING_COUNTED: ImportCounts = {
  goals: 0,
  quotes: 0,
  collections: 0,
  pomodoroSessions: 0,
  reminders: 0,
  conceptCards: 0,
  quickLinks: 0,
  settings: 0,
};

// Unreadable habit data must not blank the rest of the page.
async function readHabitHistory(): Promise<HabitDay[]> {
  try {
    return await getHabitHistory();
  } catch (error) {
    logger.error('Error reading habit history', error);
    return [];
  }
}

async function readHabitReminders(): Promise<Reminder[]> {
  try {
    return splitReminders(await getReminders()).habits;
  } catch (error) {
    logger.error('Error reading reminders for habits', error);
    return [];
  }
}

interface InsightsStore {
  insights: InsightsData | null;
  analytics: AdvancedAnalytics | null;
  // Null when nothing was ever tracked (e.g. the extension, which has no posture tracking).
  postureSummary: PostureSummary | null;
  habitReminders: Reminder[];
  habitHistory: HabitDay[];
  isLoading: boolean;
  error: string | null;

  // Data for export
  quotes: Quote[];
  goals: Goal[];
  pomodoroSessions: PomodoroSession[];

  // Import state
  importValidation: ImportValidation | null;
  isImporting: boolean;

  // Actions
  initialize: () => Promise<void>;
  refresh: () => Promise<void>;
  exportAsJSON: () => void;
  exportAsCSV: (type: 'daily' | 'weekly' | 'monthly' | 'goals' | 'pomodoros') => Promise<void>;
  exportAllAsJSON: () => Promise<void>;

  // Import actions
  validateImportFile: (file: File) => Promise<ImportValidation>;
  executeImport: (options: ImportOptions) => Promise<ImportResult>;
  clearImportValidation: () => void;
}

export const useInsightsStore = create<InsightsStore>((set, get) => ({
  insights: null,
  analytics: null,
  postureSummary: null,
  habitReminders: [],
  habitHistory: [],
  isLoading: true,
  error: null,
  quotes: [],
  goals: [],
  pomodoroSessions: [],
  importValidation: null,
  isImporting: false,

  initialize: async () => {
    try {
      set({ isLoading: true, error: null });

      // Load all data needed for insights
      const [quotes, goals, pomodoroSessions, rawPostureStats, habitReminders, habitHistory] =
        await Promise.all([
          getQuotes(),
          getGoals(),
          getPomodoroSessions(),
          getPostureStats(),
          readHabitReminders(),
          readHabitHistory(),
        ]);
      // Read through the same shape guard the controller flushes through, so a
      // skewed persisted blob can't reach the card as NaN or a thrown summary.
      const postureStats = prunePostureStats(rawPostureStats, getTodayDateString());

      // Calculate insights and analytics
      const insights = calculateInsights(quotes, goals, pomodoroSessions);
      const analytics = calculateAdvancedAnalytics(goals, pomodoroSessions);
      const postureSummary =
        postureStats.length > 0 ? summarizePosture(postureStats, getTodayDateString()) : null;

      set({
        insights,
        analytics,
        postureSummary,
        habitReminders,
        habitHistory,
        quotes,
        goals,
        pomodoroSessions,
        isLoading: false,
      });
    } catch (error) {
      logger.error('Error initializing insights store', error);
      const errorMessage = 'Failed to load insights. Please refresh the page.';
      set({ error: errorMessage, isLoading: false });
      useToastStore.getState().error(errorMessage);
    }
  },

  refresh: async () => {
    try {
      set({ error: null });

      // Reload data and recalculate insights
      const [quotes, goals, pomodoroSessions, rawPostureStats, habitReminders, habitHistory] =
        await Promise.all([
          getQuotes(),
          getGoals(),
          getPomodoroSessions(),
          getPostureStats(),
          readHabitReminders(),
          readHabitHistory(),
        ]);
      // Read through the same shape guard the controller flushes through, so a
      // skewed persisted blob can't reach the card as NaN or a thrown summary.
      const postureStats = prunePostureStats(rawPostureStats, getTodayDateString());

      const insights = calculateInsights(quotes, goals, pomodoroSessions);
      const analytics = calculateAdvancedAnalytics(goals, pomodoroSessions);
      const postureSummary =
        postureStats.length > 0 ? summarizePosture(postureStats, getTodayDateString()) : null;

      set({
        insights,
        analytics,
        postureSummary,
        habitReminders,
        habitHistory,
        quotes,
        goals,
        pomodoroSessions,
      });
    } catch (error) {
      logger.error('Error refreshing insights', error);
      const errorMessage = 'Failed to refresh insights. Please try again.';
      set({ error: errorMessage });
      useToastStore.getState().error(errorMessage);
    }
  },

  exportAsJSON: () => {
    try {
      const { insights, analytics } = get();
      if (!insights || !analytics) {
        useToastStore.getState().error('No data available to export');
        return;
      }

      const exportData = {
        exportDate: new Date().toISOString(),
        insights,
        analytics,
      };

      const json = JSON.stringify(exportData, null, 2);
      const filename = `cuewise-analytics-${getTodayDateString()}.json`;
      downloadFile(json, filename, 'application/json');

      useToastStore.getState().success('Analytics exported successfully');
    } catch (error) {
      logger.error('Error exporting analytics', error);
      useToastStore.getState().error('Failed to export analytics');
    }
  },

  exportAsCSV: async (type: 'daily' | 'weekly' | 'monthly' | 'goals' | 'pomodoros') => {
    try {
      const { analytics } = get();
      let csv = '';
      let filename = '';

      switch (type) {
        case 'daily':
          if (!analytics?.dailyTrends) {
            useToastStore.getState().error('No daily trends data available');
            return;
          }
          csv = exportDailyTrendsCSV(analytics.dailyTrends);
          filename = `cuewise-daily-trends-${getTodayDateString()}.csv`;
          break;
        case 'weekly':
          if (!analytics?.weeklyTrends) {
            useToastStore.getState().error('No weekly trends data available');
            return;
          }
          csv = exportWeeklyTrendsCSV(analytics.weeklyTrends);
          filename = `cuewise-weekly-trends-${getTodayDateString()}.csv`;
          break;
        case 'monthly':
          if (!analytics?.monthlyTrends) {
            useToastStore.getState().error('No monthly trends data available');
            return;
          }
          csv = exportMonthlyTrendsCSV(analytics.monthlyTrends);
          filename = `cuewise-monthly-trends-${getTodayDateString()}.csv`;
          break;
        // Raw for the two entity exports, same reason as the JSON backup: a spreadsheet of
        // the user's goals should hold their goals, not the subset this build can render.
        // Read inside the branch — a refusal must not fail an export that never reads it.
        case 'goals': {
          const goals = await getGoalsRaw();
          if (goals.length === 0) {
            useToastStore.getState().error('No goals data available');
            return;
          }
          csv = exportGoalsCSV(goals);
          filename = `cuewise-goals-${getTodayDateString()}.csv`;
          break;
        }
        case 'pomodoros': {
          const pomodoroSessions = await getPomodoroSessionsRaw();
          if (pomodoroSessions.length === 0) {
            useToastStore.getState().error('No pomodoro sessions data available');
            return;
          }
          csv = exportPomodoroSessionsCSV(pomodoroSessions);
          filename = `cuewise-pomodoros-${getTodayDateString()}.csv`;
          break;
        }
      }

      downloadFile(csv, filename, 'text/csv');
      useToastStore.getState().success('Data exported successfully');
    } catch (error) {
      logger.error('Error exporting CSV', error);
      useToastStore.getState().error('Failed to export data');
    }
  },

  exportAllAsJSON: async () => {
    try {
      const { insights, analytics } = get();
      // Read raw rather than reuse the rendered state: a backup's whole contract is
      // faithfulness, and the rendering reads hide items this build cannot parse. Exporting
      // that view would omit them silently under a "complete export" label — and importing
      // the file back writes the reduced set over storage, losing the device copy too.
      const [quotes, goals, pomodoroSessions] = await Promise.all([
        getQuotesRaw(),
        getGoalsRaw(),
        getPomodoroSessionsRaw(),
      ]);

      // The storage split's own predicate, not `isCustom` alone: a quote the user only favourited
      // or hid is stored as theirs, so the narrower rule drops it from a "complete" export.
      const customQuotes = quotes.filter(isCustomQuote);

      const extras = await readBackupExtras();

      const exportData: ExportData = {
        // Metadata for compatibility checking
        version: __APP_VERSION__,
        formatVersion: EXPORT_FORMAT_VERSION,
        exportDate: new Date().toISOString(),
        // Data (insights/analytics can be null for import-only exports)
        insights,
        analytics,
        goals,
        pomodoroSessions,
        quotes: customQuotes,
        ...extras.data,
      };

      const json = JSON.stringify(exportData, null, 2);
      const filename = `cuewise-complete-export-${getTodayDateString()}.json`;
      downloadFile(json, filename, 'application/json');

      if (extras.unreadable.length > 0) {
        useToastStore
          .getState()
          .warning(
            `Exported without your ${extras.unreadable.join(', ')}, which couldn't be read.`
          );
      } else {
        useToastStore.getState().success('Complete data exported successfully');
      }
    } catch (error) {
      logger.error('Error exporting complete data', error);
      useToastStore.getState().error('Failed to export complete data');
    }
  },

  validateImportFile: async (file: File): Promise<ImportValidation> => {
    try {
      const jsonString = await readFileAsText(file);
      const validation = parseImportData(jsonString);
      set({ importValidation: validation, error: null });
      return validation;
    } catch (error) {
      logger.error('Error validating import file', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to read file';
      const validation: ImportValidation = {
        isValid: false,
        errors: [{ field: 'file', message: errorMessage }],
        warnings: [],
        data: null,
      };
      set({ importValidation: validation, error: errorMessage });
      useToastStore.getState().error('Failed to validate import file');
      return validation;
    }
  },

  executeImport: async (options: ImportOptions): Promise<ImportResult> => {
    const { importValidation } = get();

    if (importValidation?.isValid !== true || importValidation.data === null) {
      return {
        success: false,
        imported: { ...NOTHING_COUNTED },
        skipped: { ...NOTHING_COUNTED },
        errors: [{ field: 'validation', message: 'No valid import data available' }],
      };
    }

    set({ isImporting: true, error: null });

    // Track partial progress for accurate reporting on failure
    const result: ImportResult = {
      success: true,
      imported: { ...NOTHING_COUNTED },
      skipped: { ...NOTHING_COUNTED },
      errors: [],
    };

    try {
      const data = importValidation.data;
      const skipDuplicates = options.skipDuplicates === true;

      for (const section of IMPORT_SECTIONS) {
        if (options.sections[section]) {
          const { importedCount, skippedCount } = await restoreSection(
            section,
            data,
            skipDuplicates
          );
          result.imported[section] = importedCount;
          result.skipped[section] = skippedCount;
        }
      }

      // Refresh insights after import
      await get().refresh();

      const { settings: importedSettings, ...importedLists } = result.imported;
      const totalImported = Object.values(importedLists).reduce((sum, count) => sum + count, 0);
      if (totalImported > 0) {
        useToastStore.getState().success(`Successfully imported ${totalImported} items`);
      } else if (importedSettings > 0) {
        useToastStore.getState().success('Settings restored');
      } else {
        useToastStore.getState().warning('No new items to import');
      }

      set({ isImporting: false, importValidation: null });
      return result;
    } catch (error) {
      logger.error('Error executing import', error);

      let userMessage = 'Failed to import data. Please try again.';
      const technicalMessage =
        error instanceof Error ? error.message : 'Import failed unexpectedly';

      if (error instanceof Error) {
        // assertPersisted carries the structured StorageError as cause; the
        // name/message sniffs remain for errors thrown outside the storage port.
        const cause = error.cause as Partial<StorageError> | undefined;
        if (
          cause?.type === 'quota_exceeded' ||
          cause?.type === 'per_item_quota_exceeded' ||
          error.name === 'QuotaExceededError' ||
          error.message.includes('quota')
        ) {
          userMessage = 'Storage space is full. Please clear some data and try again.';
        }
      }

      useToastStore.getState().error(userMessage);
      set({ isImporting: false, error: userMessage });

      // Return partial progress - some items may have been imported before the failure
      return {
        success: false,
        imported: result.imported,
        skipped: result.skipped,
        errors: [{ field: 'import', message: technicalMessage }],
      };
    }
  },

  clearImportValidation: () => {
    set({ importValidation: null, isImporting: false });
  },
}));
