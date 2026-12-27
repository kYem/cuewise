import { Download } from 'lucide-react';
import type React from 'react';

type CsvExport = 'daily' | 'weekly' | 'monthly' | 'goals' | 'pomodoros';

interface ExportControlsProps {
  onExportJSON: () => void;
  onExportCSV: (type: CsvExport) => void;
}

const CSV_EXPORTS: { type: CsvExport; label: string; detail: string }[] = [
  { type: 'daily', label: 'Daily trends', detail: 'last 30 days' },
  { type: 'weekly', label: 'Weekly trends', detail: 'last 12 weeks' },
  { type: 'monthly', label: 'Monthly trends', detail: 'last 6 months' },
  { type: 'goals', label: 'Goals', detail: 'all of them' },
  { type: 'pomodoros', label: 'Pomodoro sessions', detail: 'all of them' },
];

const ExportRow: React.FC<{
  label: string;
  detail: string;
  format: 'JSON' | 'CSV';
  onExport: () => void;
}> = ({ label, detail, format, onExport }) => (
  <li>
    <button
      type="button"
      onClick={onExport}
      className="focus-ring flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-surface-variant"
    >
      <span className="min-w-0">
        <span className="font-medium text-primary">{label}</span>
        <span className="text-secondary">, {detail}</span>
      </span>
      <span className="flex flex-shrink-0 items-center gap-1.5 text-xs font-medium text-secondary">
        {format}
        <Download className="h-4 w-4" aria-hidden="true" />
      </span>
    </button>
  </li>
);

export const ExportControls: React.FC<ExportControlsProps> = ({ onExportJSON, onExportCSV }) => (
  <section aria-labelledby="other-exports-heading">
    <h3 id="other-exports-heading" className="text-sm font-semibold text-primary">
      Other Exports
    </h3>
    <p className="mt-1 text-sm text-secondary">Reports for a spreadsheet or your own analysis.</p>
    <ul className="-mx-2 mt-3">
      <ExportRow
        label="Analytics"
        detail="insights and trends"
        format="JSON"
        onExport={onExportJSON}
      />
      {CSV_EXPORTS.map((item) => (
        <ExportRow
          key={item.type}
          label={item.label}
          detail={item.detail}
          format="CSV"
          onExport={() => onExportCSV(item.type)}
        />
      ))}
    </ul>
  </section>
);
