import { logger } from '@cuewise/shared';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type CaptureDraft, draftHasContent } from '../capture/capture-draft';
import { CapturePopup } from './CapturePopup';
import { type CapturePopupApi, chromeCapturePopupApi } from './capture-popup-api';
import { type LocalBuild, ToolbarOverview } from './ToolbarOverview';

type View = 'loading' | 'overview' | 'capture';

export const PopupRoot: React.FC<{ api?: CapturePopupApi; localBuild?: LocalBuild }> = ({
  api = chromeCapturePopupApi,
  localBuild,
}) => {
  const [view, setView] = useState<View>('loading');
  const [overviewMounted, setOverviewMounted] = useState(false);
  const latest = useRef<CaptureDraft>({ kind: 'concept', text: '', pageUrl: '' });

  const showOverview = useCallback(() => {
    setOverviewMounted(true);
    setView('overview');
  }, []);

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
  }, [api, showOverview]);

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
    return null;
  }
  // Stays mounted under the form once shown, so Back returns to the same overview.
  return (
    <>
      {overviewMounted && (
        <div hidden={view !== 'overview'}>
          <ToolbarOverview onCapture={() => setView('capture')} localBuild={localBuild} />
        </div>
      )}
      {view === 'capture' && <CapturePopup api={captureApi} onBack={back} />}
    </>
  );
};
