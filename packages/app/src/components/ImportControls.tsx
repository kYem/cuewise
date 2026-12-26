import {
  type ExportData,
  IMPORT_SECTIONS,
  type ImportOptions,
  type ImportResult,
  type ImportSection,
  type ImportValidation,
  logger,
} from '@cuewise/shared';
import { AlertCircle, AlertTriangle, Upload } from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';
import { primaryActionClass, secondaryActionClass } from './action-button-class';

// Per-item warnings survive aggregation (a skipped row names its index), so an unbounded list
// would push the Import button off the bottom of the page on a large file.
const WARNING_PREVIEW_LIMIT = 5;

const SECTION_LABELS: Record<ImportSection, string> = {
  goals: 'Goals',
  quotes: 'Custom quotes',
  collections: 'Quote collections',
  pomodoroSessions: 'Pomodoro sessions',
  reminders: 'Reminders',
  conceptCards: 'Concept cards',
  quickLinks: 'Quick links',
  settings: 'Settings',
};

function countIn(data: ExportData, section: ImportSection): number {
  return section === 'settings' ? Object.keys(data.settings).length : data[section].length;
}

interface ImportControlsProps {
  importValidation: ImportValidation | null;
  isImporting: boolean;
  onValidateFile: (file: File) => Promise<ImportValidation>;
  onExecuteImport: (options: ImportOptions) => Promise<ImportResult>;
  onClearValidation: () => void;
  children?: React.ReactNode;
}

const checkboxClass = 'focus-ring mt-0.5 h-4 w-4 flex-shrink-0 rounded accent-primary-600';

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

const FileNotice: React.FC<{
  tone: 'error' | 'warning';
  title: string;
  lines: string[];
}> = ({ tone, title, lines }) => {
  const Icon = tone === 'error' ? AlertCircle : AlertTriangle;
  return (
    <div className="flex gap-3">
      <Icon
        className={`mt-0.5 h-5 w-5 flex-shrink-0 ${tone === 'error' ? 'text-error' : 'text-warning'}`}
        aria-hidden="true"
      />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-primary">{title}</p>
        <ul className="mt-1 space-y-0.5 break-words text-sm text-secondary">
          {lines.map((line, i) => (
            <li key={`${i}-${line}`}>{line}</li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export const ImportControls: React.FC<ImportControlsProps> = ({
  importValidation,
  isImporting,
  onValidateFile,
  onExecuteImport,
  onClearValidation,
  children,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [options, setOptions] = useState<ImportOptions>({
    sections: {
      goals: true,
      quotes: true,
      collections: true,
      pomodoroSessions: true,
      reminders: true,
      conceptCards: true,
      quickLinks: true,
      settings: true,
    },
    skipDuplicates: true,
  });

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file !== undefined) {
      try {
        // Store handles expected errors internally and sets validation state
        await onValidateFile(file);
      } catch (error) {
        // Unexpected errors that weren't caught by the store
        logger.error('Unexpected error during file validation', error);
      }
    }
  };

  const handleImport = async () => {
    try {
      const result = await onExecuteImport(options);
      // Only reset file input on successful import
      if (result.success === true && fileInputRef.current !== null) {
        fileInputRef.current.value = '';
      }
    } catch (error) {
      // Unexpected errors that weren't caught by the store
      logger.error('Unexpected error during import execution', error);
    }
  };

  const handleClear = () => {
    onClearValidation();
    if (fileInputRef.current !== null) {
      fileInputRef.current.value = '';
    }
  };

  const data = importValidation?.data;
  const offered = data ? IMPORT_SECTIONS.filter((section) => countIn(data, section) > 0) : [];
  const canImport = importValidation?.isValid === true && offered.length > 0;
  const warnings = importValidation?.warnings ?? [];
  const shownWarnings = warnings.slice(0, WARNING_PREVIEW_LIMIT);
  if (warnings.length > WARNING_PREVIEW_LIMIT) {
    shownWarnings.push(`+ ${warnings.length - WARNING_PREVIEW_LIMIT} more`);
  }

  return (
    <div>
      <div className="mt-6 flex flex-wrap gap-3">
        {children}
        <label
          className={`${secondaryActionClass} cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-500`}
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          {importValidation ? 'Choose a Different File' : 'Restore from Backup'}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleFileSelect}
            className="sr-only"
          />
        </label>
      </div>

      {importValidation && (
        <div className="mt-8 space-y-6 border-t border-divider pt-6">
          {canImport && data && (
            <div>
              <h3 className="text-lg font-semibold text-primary">
                Backup from{' '}
                {new Date(data.exportDate).toLocaleDateString(undefined, {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </h3>
              <p className="mt-1 text-sm text-secondary">
                Made with Cuewise {data.version}. Choose what to bring in.
              </p>
            </div>
          )}

          {importValidation.isValid && !canImport && (
            <div>
              <h3 className="text-lg font-semibold text-primary">Nothing to Restore</h3>
              <p className="mt-1 text-sm text-secondary">
                We found nothing to bring in. Check that you chose a Cuewise complete export.
              </p>
            </div>
          )}

          {!importValidation.isValid && (
            <FileNotice
              tone="error"
              title="This file can't be restored"
              lines={importValidation.errors.map((error) => `${error.field}: ${error.message}`)}
            />
          )}

          {warnings.length > 0 && (
            <FileNotice
              tone="warning"
              title={plural(warnings.length, 'warning')}
              lines={shownWarnings}
            />
          )}

          {canImport && data && (
            <fieldset disabled={isImporting}>
              <legend className="sr-only">What to restore</legend>
              <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
                {offered.map((section) => (
                  <label key={section} className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={options.sections[section]}
                      onChange={(e) =>
                        setOptions({
                          ...options,
                          sections: { ...options.sections, [section]: e.target.checked },
                        })
                      }
                      className={checkboxClass}
                    />
                    <span className="text-sm text-primary">
                      {SECTION_LABELS[section]}
                      {section !== 'settings' && (
                        <>
                          {' '}
                          <span className="ml-1 text-secondary tabular-nums">
                            {countIn(data, section)}
                          </span>
                        </>
                      )}
                      {section === 'settings' && (
                        <span className="mt-0.5 block text-xs text-secondary">
                          Replaces your current settings. A note you already have is kept.
                        </span>
                      )}
                    </span>
                  </label>
                ))}
              </div>
              <label className="mt-5 flex cursor-pointer items-start gap-3 border-t border-divider pt-5">
                <input
                  type="checkbox"
                  checked={options.skipDuplicates}
                  onChange={(e) => setOptions({ ...options, skipDuplicates: e.target.checked })}
                  className={checkboxClass}
                />
                <span className="text-sm text-primary">
                  Skip duplicates (recommended)
                  <span className="mt-0.5 block text-xs text-secondary">
                    Items you already have are left as they are.
                  </span>
                </span>
              </label>
            </fieldset>
          )}

          <div className="flex flex-wrap gap-3">
            {canImport && (
              <button
                type="button"
                onClick={handleImport}
                disabled={isImporting || !offered.some((section) => options.sections[section])}
                className={primaryActionClass}
              >
                {isImporting ? 'Importing...' : 'Import Selected'}
              </button>
            )}
            <button type="button" onClick={handleClear} className={secondaryActionClass}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
