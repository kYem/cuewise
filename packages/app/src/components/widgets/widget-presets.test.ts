import { DEFAULT_SETTINGS } from '@cuewise/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeSource } from '../../inbox/__fixtures__/inbox.fixtures';
import { offerInboxWidget } from '../../inbox/inbox-widget';
import {
  everyWidget,
  everyWidgetButCalendar,
  widgetPatchOf,
} from '../__fixtures__/widget-picker.fixtures';
import { widgetPresets } from './widget-presets';

function preset(id: string, featureEnabled = true) {
  return widgetPresets(featureEnabled).find((p) => p.id === id);
}

// Every widget is on offer unless a test withholds one.
beforeEach(() => {
  offerInboxWidget([fakeSource([])]);
});

describe('widgetPresets', () => {
  it('turns every widget off for minimal', () => {
    expect(preset('minimal')?.patch).toEqual(everyWidget(false));
  });

  it('matches the shipped defaults for recommended', () => {
    expect(preset('recommended')?.patch).toEqual(widgetPatchOf((key) => DEFAULT_SETTINGS[key]));
  });

  it('turns every widget on for everything', () => {
    expect(preset('everything')?.patch).toEqual(everyWidget(true));
  });

  it.each(['minimal', 'recommended', 'everything'])(
    'leaves the calendar key out of %s on a build that cannot render it',
    (id) => {
      expect(preset(id, false)?.patch).not.toHaveProperty('newTabShowCalendar');
    }
  );

  it('still writes the remaining widgets when the calendar is not offered', () => {
    expect(preset('everything', false)?.patch).toEqual(everyWidgetButCalendar(true));
  });
});
