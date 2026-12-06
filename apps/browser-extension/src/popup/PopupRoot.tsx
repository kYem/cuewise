import { logger } from '@cuewise/shared';
import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CaptureDraft } from '../capture/capture-draft';
import { CapturePopup } from './CapturePopup';
import { type CapturePopupApi, chromeCapturePopupApi } from './capture-popup-api';
import { ToolbarOverview } from './ToolbarOverview';

/** A selection or an edit in progress means the user came to save something. */
export function draftHasContent(draft: CaptureDraft): boolean {
  return [draft.text, draft.term, draft.definition, draft.quoteText].some(
    (value) => (value ?? '').trim() !== ''
  );
}

type View = 'loading' | 'overview' | 'capture' | 'capture-from-overview';

export const PopupRoot: React.FC<{ api?: CapturePopupApi }> = ({ api = chromeCapturePopupApi }) => {
  const [view, setView] = useState<View>('loading');
  const latest = useRef<CaptureDraft>({ kind: 'concept', text: '', pageUrl: '' });

  useEffect(() => {
    api
      .loadDraft()
      .then((draft) => {
        latest.current = draft;
        setView(draftHasContent(draft) ? 'capture' : 'overview');
      })
      .catch((error: unknown) => {
        logger.error('Could not load the capture draft', error);
        setView('overview');
      });
  }, [api]);

  // Keeps edits made before Back, so returning to the form resumes them.
  const captureApi = useMemo<CapturePopupApi>(
    () => ({
      ...api,
      loadDraft: async () => latest.current,
      persistDraft: async (draft) => {
        latest.current = draft;
        await api.persistDraft(draft);
      },
    }),
    [api]
  );

  if (view === 'loading') {
    return <main className="w-[360px] p-4" aria-busy="true" />;
  }
  if (view === 'capture') {
    return <CapturePopup api={captureApi} />;
  }
  // Stays mounted under the form: it marked the mail seen, so a remount would show it as gone.
  return (
    <>
      <div hidden={view !== 'overview'}>
        <ToolbarOverview onCapture={() => setView('capture-from-overview')} />
      </div>
      {view === 'capture-from-overview' && (
        <CapturePopup api={captureApi} onBack={() => setView('overview')} />
      )}
    </>
  );
};
