import {
  CATEGORY_COLORS,
  formatFocusTime,
  getMostViewedCategory,
  type InsightsData,
  type PostureSummary,
  QUOTE_CATEGORIES,
} from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import {
  Award,
  Calendar,
  Clock,
  Download,
  Flag,
  Flame,
  PersonStanding,
  Target,
  TrendingUp,
} from 'lucide-react';
import type React from 'react';
import { useEffect, useState } from 'react';
import { useConceptCardsStore } from '../stores/concept-cards-store';
import { useInsightsStore } from '../stores/insights-store';
import { useSettingsStore } from '../stores/settings-store';
import { primaryActionClass, secondaryActionClass } from './action-button-class';
import { ConceptInsights } from './ConceptInsights';
import { ExportControls } from './ExportControls';
import { FocusHeatmap } from './FocusHeatmap';
import { GoalCompletionChart } from './GoalCompletionChart';
import { HabitsSection } from './HabitsSection';
import { ImportControls } from './ImportControls';
import { PageHeader } from './PageHeader';
import { type StatFigure, StatFigures } from './StatFigures';
import { StorageIndicator } from './StorageIndicator';
import { TrendChart } from './TrendChart';

type InsightsTab = 'overview' | 'analytics' | 'concepts' | 'exports';

function days(count: number): string {
  return `${count} ${count === 1 ? 'day' : 'days'}`;
}

function buildTodayFigures(
  insights: InsightsData,
  postureSummary: PostureSummary | null
): StatFigure[] {
  const figures: StatFigure[] = [
    {
      label: 'Focus Time Today',
      value: formatFocusTime(insights.focusTimeToday),
      icon: Clock,
      detail: `${formatFocusTime(insights.focusTimeThisWeek)} this week`,
    },
    {
      label: 'Pomodoros Today',
      value: insights.pomodorosCompletedToday,
      icon: Calendar,
      detail: 'Focus sessions completed',
    },
    {
      label: 'Goals Today',
      value: insights.goalsCompletedToday,
      icon: Target,
      detail: `${insights.goalsCompletedThisWeek} this week · ${insights.goalsCompletedThisMonth} this month`,
    },
    {
      label: 'Current Streak',
      value: insights.streak.current,
      icon: Flame,
      highlightIcon: insights.streak.current > 0,
      detail: `Longest: ${days(insights.streak.longest)}`,
    },
  ];
  if (insights.activeGoals !== undefined) {
    figures.push({
      label: 'Active Goals',
      value: insights.activeGoals,
      icon: Flag,
      detail: `${insights.avgGoalProgress ?? 0}% average progress`,
    });
  }
  if (postureSummary) {
    figures.push({
      label: 'Upright Today',
      value: postureSummary.todayPercent === null ? '—' : `${postureSummary.todayPercent}%`,
      icon: PersonStanding,
      detail: `${
        postureSummary.sevenDayPercent === null
          ? 'No week data yet'
          : `7-day avg ${postureSummary.sevenDayPercent}%`
      } · ${postureSummary.trackedHoursToday}h tracked`,
    });
  }
  figures.push({
    label: 'Quotes Viewed',
    value: insights.totalQuotesViewed,
    icon: TrendingUp,
    detail: `${insights.quotesViewedThisWeek} this week`,
  });
  return figures;
}

export const InsightsPage: React.FC = () => {
  const {
    insights,
    analytics,
    postureSummary,
    habitReminders,
    habitHistory,
    isLoading,
    initialize,
    exportAsJSON,
    exportAsCSV,
    exportAllAsJSON,
    importValidation,
    isImporting,
    validateImportFile,
    executeImport,
    clearImportValidation,
  } = useInsightsStore();
  const [activeTab, setActiveTab] = useState<InsightsTab>('overview');
  const conceptCards = useConceptCardsStore((state) => state.cards);
  const initializeConcepts = useConceptCardsStore((state) => state.initialize);
  const conceptsEnabled = useSettingsStore((state) => state.settings.conceptCardsEnabled);
  // Turning on cloud sync turns syncEnabled off, so this alone means Chrome sync without an account.
  const chromeSyncOn = useSettingsStore((state) => state.settings.syncEnabled);
  const showConcepts = conceptsEnabled && conceptCards.length > 0;

  useEffect(() => {
    initialize();
  }, [initialize]);

  useEffect(() => {
    initializeConcepts();
  }, [initializeConcepts]);

  // If the Concepts tab is open but its data goes away (feature disabled or the
  // last card deleted), fall back to Overview so the page never renders blank.
  useEffect(() => {
    if (!showConcepts && activeTab === 'concepts') {
      setActiveTab('overview');
    }
  }, [showConcepts, activeTab]);

  if (isLoading) {
    return (
      <div className="min-h-screen w-full p-8 bg-background flex items-center justify-center">
        <div className="text-secondary">Loading insights...</div>
      </div>
    );
  }

  if (!insights) {
    return (
      <div className="min-h-screen w-full p-8 bg-background flex items-center justify-center">
        <div className="text-secondary">No insights available</div>
      </div>
    );
  }

  const mostViewedCategory = getMostViewedCategory(insights.categoryViewCounts);
  const todayFigures = buildTodayFigures(insights, postureSummary);
  const tabs: { id: InsightsTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'analytics', label: 'Advanced Analytics' },
    ...(showConcepts ? [{ id: 'concepts' as const, label: 'Concepts' }] : []),
    { id: 'exports', label: 'Exports' },
  ];

  // Calculate max count for category heatmap scaling
  const maxCategoryCount = Math.max(...Object.values(insights.categoryViewCounts));

  return (
    <div className="min-h-screen w-full bg-background">
      <PageHeader
        currentPage="insights"
        title="Your Insights"
        subtitle="Track your productivity journey and celebrate your progress"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8 inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-surface-variant p-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'whitespace-nowrap rounded-full px-3 sm:px-4 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                activeTab === tab.id
                  ? 'bg-surface text-primary shadow-sm'
                  : 'text-secondary hover:text-primary'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'overview' && (
          <>
            <section
              aria-label="Today at a glance"
              className="bg-surface rounded-xl shadow-lg p-6 sm:p-8 mb-8"
            >
              <StatFigures figures={todayFigures} />
            </section>

            {analytics ? (
              <FocusHeatmap data={analytics.pomodoroHeatmap.weekdayHourDistribution} />
            ) : null}

            <HabitsSection
              habits={habitReminders}
              habitHistory={habitHistory}
              chromeSyncOn={chromeSyncOn}
            />

            <div className="bg-surface rounded-xl shadow-lg p-8 mb-8">
              <div className="flex items-center gap-3 mb-6">
                <Award className="w-6 h-6 text-primary-600" />
                <h2 className="text-2xl font-bold text-primary">Category Insights</h2>
              </div>

              {mostViewedCategory && (
                <div className="mb-6 p-4 bg-primary-50 rounded-lg">
                  <p className="text-sm text-secondary">
                    Your most viewed category is{' '}
                    <span className="font-bold text-primary-700">
                      {QUOTE_CATEGORIES[mostViewedCategory.category]}
                    </span>{' '}
                    with {mostViewedCategory.count}{' '}
                    {mostViewedCategory.count === 1 ? 'view' : 'views'}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Object.entries(insights.categoryViewCounts).map(([category, count]) => {
                  const categoryKey = category as keyof typeof QUOTE_CATEGORIES;
                  const percentage = maxCategoryCount > 0 ? (count / maxCategoryCount) * 100 : 0;

                  return (
                    <div key={category} className="flex items-center gap-3">
                      <div className="w-32 text-sm font-medium text-primary">
                        {QUOTE_CATEGORIES[categoryKey]}
                      </div>
                      <div className="flex-1 h-8 bg-divider rounded-lg overflow-hidden relative">
                        <div
                          className="h-full rounded-lg transition-all duration-500"
                          style={{
                            width: `${percentage}%`,
                            backgroundColor: CATEGORY_COLORS[categoryKey],
                          }}
                        />
                        <div className="absolute inset-0 flex items-center justify-end pr-3">
                          <span className="text-xs font-semibold text-primary">{count}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-surface rounded-xl shadow-lg p-8">
              <StorageIndicator mode="full" />
            </div>
          </>
        )}

        {activeTab === 'analytics' && analytics && (
          <div className="space-y-8">
            <GoalCompletionChart data={analytics.goalCompletionRate} />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <TrendChart
                title="Daily Trends (Last 30 Days)"
                data={analytics.dailyTrends.map((d) => ({
                  label: new Date(d.date).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  }),
                  goalsCompleted: d.goalsCompleted,
                  focusTime: d.focusTime,
                  pomodorosCompleted: d.pomodorosCompleted,
                }))}
                metric="goals"
              />

              <TrendChart
                title="Weekly Trends (Last 12 Weeks)"
                data={analytics.weeklyTrends.map((w) => ({
                  label: w.weekLabel,
                  goalsCompleted: w.goalsCompleted,
                  focusTime: w.focusTime,
                  pomodorosCompleted: w.pomodorosCompleted,
                }))}
                metric="focus"
              />
            </div>

            <TrendChart
              title="Monthly Trends (Last 6 Months)"
              data={analytics.monthlyTrends.map((m) => ({
                label: m.month,
                goalsCompleted: m.goalsCompleted,
                focusTime: m.focusTime,
                pomodorosCompleted: m.pomodorosCompleted,
              }))}
              metric="pomodoros"
            />
          </div>
        )}

        {activeTab === 'concepts' && showConcepts ? <ConceptInsights /> : null}

        {activeTab === 'exports' && (
          <div className="glass-panel grid gap-8 rounded-xl bg-surface p-6 shadow-lg sm:p-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-12">
            <section aria-labelledby="backup-heading">
              <h2 id="backup-heading" className="text-2xl font-bold text-primary sm:text-3xl">
                Back Up Your Cuewise
              </h2>
              <p className="mt-3 max-w-prose text-base text-secondary">
                One file holds your goals, quotes, reminders, concept cards, quick links, focus
                sessions and settings. Keep it somewhere safe, then restore it here or on a new
                device.
              </p>
              <p className="mt-2 max-w-prose text-sm text-secondary">
                Not included: connected accounts, an uploaded background, custom playlists, weather
                location and posture history.
              </p>
              <ImportControls
                importValidation={importValidation}
                isImporting={isImporting}
                onValidateFile={validateImportFile}
                onExecuteImport={executeImport}
                onClearValidation={clearImportValidation}
              >
                <button
                  type="button"
                  onClick={exportAllAsJSON}
                  className={importValidation ? secondaryActionClass : primaryActionClass}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Complete Export
                </button>
              </ImportControls>
            </section>
            <div className="border-t border-divider pt-8 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-12">
              <ExportControls onExportJSON={exportAsJSON} onExportCSV={exportAsCSV} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
