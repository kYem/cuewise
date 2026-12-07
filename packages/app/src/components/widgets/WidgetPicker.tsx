import { type CornerPosition, logger, type Settings } from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import { PanelLeft, PanelRight } from 'lucide-react';
import type React from 'react';
import { useSettingsStore } from '../../stores/settings-store';
import { Switch } from '../settings/SettingControls';
import { offeredHomeWidgets, widgetPatch } from './widget-catalog';
import { matchesPreset, widgetPresets } from './widget-presets';

const CORNERS: { value: CornerPosition; label: string; Icon: typeof PanelLeft }[] = [
  { value: 'left', label: 'Left', Icon: PanelLeft },
  { value: 'right', label: 'Right', Icon: PanelRight },
];

interface WidgetPickerProps {
  showPresets?: boolean;
}

export const WidgetPicker: React.FC<WidgetPickerProps> = ({ showPresets = false }) => {
  const settings = useSettingsStore((state) => state.settings);
  const updateSettings = useSettingsStore((state) => state.updateSettings);
  const widgets = offeredHomeWidgets();
  const save = (patch: Partial<Settings>) => {
    updateSettings(patch).catch((error: unknown) =>
      logger.error('Could not save the widget settings', error)
    );
  };

  return (
    <div className="space-y-1">
      {showPresets && (
        <div className="mb-2 flex gap-1.5">
          {widgetPresets().map((preset) => {
            const active = matchesPreset(settings, preset.patch);

            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => save(preset.patch)}
                className={cn(
                  'flex-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'border-transparent bg-primary-600 text-white'
                    : 'border-border bg-surface text-secondary hover:bg-surface-variant hover:text-primary'
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      )}
      {widgets.map((widget) => {
        const enabled = settings[widget.key];
        const Setup = widget.setup;
        const where = widget.where(settings);
        const position = widget.position;

        return (
          <div key={widget.key} className="rounded-lg px-2 py-2 hover:bg-surface-variant">
            <div className="flex items-center gap-3">
              {widget.icon}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-primary">{widget.label}</p>
                <p className="text-xs text-secondary">{widget.help}</p>
              </div>
              {where === 'Center' && (
                <span className="flex-shrink-0 text-xs text-tertiary">Center</span>
              )}
              {enabled && position !== undefined && where !== 'Center' && (
                <fieldset
                  aria-label={`${widget.label} position`}
                  className="m-0 flex min-w-0 flex-shrink-0 rounded-full border-0 bg-surface-variant p-0.5"
                >
                  {CORNERS.map(({ value, label, Icon }) => {
                    const active = settings[position] === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-label={label}
                        title={`Top ${value}`}
                        aria-pressed={active}
                        onClick={() => save({ [position]: value })}
                        className={cn(
                          'rounded-full p-1 transition-colors',
                          active
                            ? 'bg-surface text-primary shadow-sm'
                            : 'text-tertiary hover:text-primary'
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    );
                  })}
                </fieldset>
              )}
              <Switch
                label={widget.label}
                checked={enabled}
                onChange={(checked) => save(widgetPatch(widget.key, checked))}
              />
            </div>
            {enabled && Setup !== undefined && <Setup />}
          </div>
        );
      })}
    </div>
  );
};
