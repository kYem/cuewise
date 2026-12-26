import {
  type ExportData,
  IMPORT_SECTIONS,
  type ImportOptions,
  type ImportResult,
  type ImportSection,
  type ImportValidation,
  logger,
} from '@cuewise/shared';
import { AlertCircle, AlertTriangle, CheckCircle2, FileUp, Upload } from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';

// Per-item warnings survive aggregation (a skipped row names its index), so an unbounded list
// would push the Import button off the bottom of the page on a large file.
const WARNING_PREVIEW_LIMIT = 5;

const SECTION_LABELS: Record<ImportSection, string> = {
  goals: 'goals',
  quotes: 'custom quotes',
  collections: 'quote collections',
  pomodoroSessions: 'pomodoro sessions',
  reminders: 'reminders',
  conceptCards: 'concept cards',
  quickLinks: 'quick links',
  settings: 'settings',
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
}

export const ImportControls: React.FC<ImportControlsProps> = ({
  importValidation,
  isImporting,
  onValidateFile,
  onExecuteImport,
  onClearValidation,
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

  return (
    <div className="bg-surface rounded-xl shadow-lg p-6">
      <h2 className="text-xl font-bold text-primary mb-4 flex items-center gap-2">
        <Upload className="w-5 h-5 text-primary-600" />
        Import Data
      </h2>

      <div className="mb-6">
        <label
          htmlFor="import-file"
          className="flex items-center gap-3 p-4 border-2 border-dashed border-border rounded-lg hover:border-primary-400 hover:bg-primary-600/10 transition-all cursor-pointer"
        >
          <FileUp className="w-6 h-6 text-primary-600" />
          <div className="flex-1">
            <div className="font-semibold text-primary">
              {importValidation ? 'Select a different file' : 'Select JSON file to import'}
            </div>
            <div className="text-xs text-secondary">Import from a previous Cuewise export</div>
          </div>
          <input
            ref={fileInputRef}
            id="import-file"
            type="file"
            accept=".json"
            onChange={handleFileSelect}
            className="sr-only"
          />
        </label>
      </div>

      {importValidation && (
        <div className="space-y-4">
          {importValidation.isValid ? (
            <div className="flex items-center gap-3 p-4 bg-green-600/10 border border-green-600/30 rounded-lg">
              <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
              <div>
                <div className="font-semibold text-green-700 dark:text-green-400">
                  File validated successfully
                </div>
                {data && (
                  <div className="text-xs text-green-600 dark:text-green-500">
                    Version {data.version} (format v{data.formatVersion}) - Exported{' '}
                    {new Date(data.exportDate).toLocaleDateString()}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 p-4 bg-red-600/10 border border-red-600/30 rounded-lg">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-red-700 dark:text-red-400">
                  Validation failed
                </div>
                <ul className="text-xs text-red-600 dark:text-red-500 mt-1 space-y-1">
                  {importValidation.errors.map((error, i) => (
                    <li key={`${error.field}-${i}`}>
                      {error.field}: {error.message}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {importValidation.warnings.length > 0 && (
            <div className="flex items-start gap-3 p-4 bg-yellow-600/10 border border-yellow-600/30 rounded-lg">
              <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-yellow-700 dark:text-yellow-400">Warnings</div>
                <ul className="text-xs text-yellow-600 dark:text-yellow-500 mt-1 space-y-1">
                  {importValidation.warnings.slice(0, WARNING_PREVIEW_LIMIT).map((warning, i) => (
                    <li key={`warning-${i}`}>{warning}</li>
                  ))}
                  {importValidation.warnings.length > WARNING_PREVIEW_LIMIT && (
                    <li>+ {importValidation.warnings.length - WARNING_PREVIEW_LIMIT} more</li>
                  )}
                </ul>
              </div>
            </div>
          )}

          {importValidation.isValid && data && offered.length > 0 && (
            <div className="p-4 border border-border rounded-lg">
              <div className="font-semibold text-primary mb-3">Data to import:</div>
              <div className="space-y-3">
                {offered.map((section) => (
                  <div key={section}>
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={options.sections[section]}
                        onChange={(e) =>
                          setOptions({
                            ...options,
                            sections: { ...options.sections, [section]: e.target.checked },
                          })
                        }
                        className="w-4 h-4 rounded border-border text-primary-600 focus:ring-primary-500"
                      />
                      <span className="text-sm text-primary">
                        Import {SECTION_LABELS[section]}
                        {section !== 'settings' && ` (${countIn(data, section)})`}
                      </span>
                    </label>
                    {section === 'settings' && (
                      <p className="text-xs text-secondary mt-1 ml-7">
                        Replaces your current settings. A note you already have is kept.
                      </p>
                    )}
                  </div>
                ))}
                <div className="border-t border-divider pt-3 mt-3">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={options.skipDuplicates}
                      onChange={(e) => setOptions({ ...options, skipDuplicates: e.target.checked })}
                      className="w-4 h-4 rounded border-border text-primary-600 focus:ring-primary-500"
                    />
                    <span className="text-sm text-primary">Skip duplicates (recommended)</span>
                  </label>
                  <p className="text-xs text-secondary mt-1 ml-7">
                    Skip items with IDs that already exist in your data
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleClear}
              className="flex-1 py-3 px-4 border-2 border-border text-secondary font-medium rounded-lg hover:bg-surface-variant transition-colors"
            >
              Cancel
            </button>
            {importValidation.isValid && offered.length > 0 && (
              <button
                type="button"
                onClick={handleImport}
                disabled={isImporting || !offered.some((section) => options.sections[section])}
                className="flex-1 py-3 px-4 bg-primary-fill hover:bg-primary-fill-hover disabled:bg-primary-fill/50 text-on-primary-fill font-medium rounded-lg transition-colors disabled:cursor-not-allowed"
              >
                {isImporting ? 'Importing...' : 'Import Selected'}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mt-4 p-3 bg-primary-600/10 border border-border rounded-lg">
        <p className="text-xs text-primary">
          <span className="font-semibold">Tip:</span> Import a complete export to restore your
          goals, quotes, reminders, concepts, quick links and settings on a new device.
        </p>
      </div>
    </div>
  );
};
