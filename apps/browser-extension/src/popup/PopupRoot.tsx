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

type View = 'loading' | 'overview' | 'capture';

export const PopupRoot: React.FC<{ api?: CapturePopupApi }> = ({ api = chromeCapturePopupApi }) => {
  const [view, setView] = useState<View>('loading');
  const [overviewMounted, setOverviewMounted] = useState(false);
  const latest = useRef<CaptureDraft>({ kind: 'concept', text: '', pageUrl: '' });

  const showOverview = () => {
    setOverviewMounted(true);
    setView('overview');
  };

  // Forgets the stored draft, or every later click on this tab would reopen the form.
  const back = (draft: CaptureDraft | null) => {
    if (draft !== null) {
      latest.current = draft;
    }
    api.discardDraft().catch((error: unknown) => {
      logger.warn('Could not discard the capture draft', { error });
    });
    showOverview();
  };

  useEffect(() => {
    api
      .loadDraft()
      .then((draft) => {
        latest.current = draft;
        if (draftHasContent(draft)) {
          setView('capture');
        } else {
          showOverview();
        }
      })
      .catch((error: unknown) => {
        logger.error('Could not load the capture draft', error);
        showOverview();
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
  // Stays mounted under the form once shown, so Back returns to the same overview.
  return (
    <>
      {overviewMounted && (
        <div hidden={view !== 'overview'}>
          <ToolbarOverview onCapture={() => setView('capture')} />
        </div>
      )}
      {view === 'capture' && <CapturePopup api={captureApi} onBack={back} />}
    </>
  );
};
