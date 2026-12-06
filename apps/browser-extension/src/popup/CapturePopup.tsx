import { isMacPlatform } from '@cuewise/app/keyboard-shortcut';
import { Segmented } from '@cuewise/app/setting-controls';
import { useSettingsStore } from '@cuewise/app/settings-store';
import { describeCapturedPage, logger } from '@cuewise/shared';
import { Button, cn } from '@cuewise/ui';
import { ArrowLeft, Check, Command, CornerDownLeft } from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type CaptureDraft,
  type CaptureFields,
  type CaptureKind,
  resolveCaptureFields,
} from '../capture/capture-draft';
import { type CapturePopupApi, chromeCapturePopupApi } from './capture-popup-api';

export const DRAFT_WRITE_DELAY_MS = 150;
export const CLOSE_AFTER_SAVE_MS = 1000;

const KIND_OPTIONS: { value: CaptureKind; label: string }[] = [
  { value: 'concept', label: 'Concept' },
  { value: 'quote', label: 'Quote' },
];

const CARD_CLASS =
  'rounded-xl border border-border bg-surface p-4 transition-colors duration-200 focus-within:border-primary-500';
const FIELD_CLASS =
  '-mx-1.5 -my-1 block w-[calc(100%+0.75rem)] resize-none rounded-md bg-transparent px-1.5 py-1 font-display font-medium text-primary transition-colors duration-200 placeholder:text-secondary focus:bg-surface-variant focus:outline-none field-sizing-content';
const RULE_CLASS = 'my-3 border-t border-border';
const LONG_FIELD_CLASS = 'max-h-56 [scrollbar-width:thin]';
const MOD_KEY_CLASS = 'hidden group-has-[[data-mod-enter]:focus]:inline-flex';
const SAVE_ON_FLAT_GLASS_CLASS =
  'bg-white/90 text-slate-900 hover:bg-white focus-visible:ring-white';
const SAVED_CLASS = 'bg-success text-white hover:bg-success disabled:opacity-100';
const ORIGIN_CLASS = 'mt-3 truncate font-sans text-xs text-secondary';

type Status = 'loading' | 'ready' | 'saving' | 'saved';

function blankFieldMessage(kind: CaptureKind, fields: CaptureFields): string | null {
  if (kind === 'concept' && (!fields.term.trim() || !fields.definition.trim())) {
    return 'Add a term and a definition first.';
  }
  if (kind === 'quote' && !fields.quoteText.trim()) {
    return 'Add the quote text first.';
  }
  return null;
}

// Host first: the line truncates, and a long page title would otherwise eat the width and cut
// off the part that says where this came from.
function describeOrigin(draft: CaptureDraft): string | null {
  const { host } = describeCapturedPage(draft.pageUrl, draft.pageTitle);
  const parts = [host, draft.pageTitle?.trim()].filter(Boolean);
  return parts.length > 0 ? `From: ${parts.join(' · ')}` : null;
}

function isPlainEnter(event: React.KeyboardEvent): boolean {
  return event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing;
}

function isModEnter(event: React.KeyboardEvent): boolean {
  return event.key === 'Enter' && (event.metaKey || event.ctrlKey);
}

interface CapturePopupProps {
  api?: CapturePopupApi;
  onBack?: (draft: CaptureDraft | null) => void;
}

export const CapturePopup: React.FC<CapturePopupProps> = ({
  api = chromeCapturePopupApi,
  onBack,
}) => {
  const [draft, setDraft] = useState<CaptureDraft | null>(null);
  const [kind, setKind] = useState<CaptureKind>('concept');
  const [fields, setFields] = useState<CaptureFields>({
    term: '',
    definition: '',
    quoteText: '',
    author: '',
  });
  const [status, setStatus] = useState<Status>('loading');
  const loaded = status !== 'loading';
  const [error, setError] = useState<string | null>(null);
  const [termInferred, setTermInferred] = useState(false);
  const onGlass = useSettingsStore((state) => state.settings.colorTheme === 'glass');

  const termRef = useRef<HTMLTextAreaElement>(null);
  const authorRef = useRef<HTMLInputElement>(null);
  const writeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingWrite = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    api
      .loadDraft()
      .then((loaded) => {
        if (cancelled) {
          return;
        }
        const resolved = resolveCaptureFields(loaded);
        setDraft(loaded);
        setKind(loaded.kind);
        setFields(resolved);
        setTermInferred(loaded.term === undefined && resolved.term !== '');
        setStatus('ready');
      })
      .catch((loadError: unknown) => {
        logger.error('Could not load the capture draft', loadError);
        if (cancelled) {
          return;
        }
        setDraft({ kind: 'concept', text: '', pageUrl: '' });
        setStatus('ready');
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  useEffect(() => {
    if (!loaded) {
      return;
    }
    if (kind === 'quote') {
      authorRef.current?.focus();
      return;
    }
    termRef.current?.focus();
    if (termInferred) {
      termRef.current?.select();
    }
  }, [kind, loaded, termInferred]);

  useEffect(
    () => () => {
      if (writeTimer.current !== null) {
        clearTimeout(writeTimer.current);
      }
    },
    []
  );

  const scheduleDraftWrite = useCallback(
    (next: CaptureDraft) => {
      if (writeTimer.current !== null) {
        clearTimeout(writeTimer.current);
      }
      writeTimer.current = setTimeout(() => {
        writeTimer.current = null;
        pendingWrite.current = api.persistDraft(next).catch((writeError: unknown) => {
          logger.error('Could not keep the capture draft', writeError);
        });
      }, DRAFT_WRITE_DELAY_MS);
    },
    [api]
  );

  const edit = (nextKind: CaptureKind, nextFields: CaptureFields) => {
    if (draft === null) {
      return;
    }
    setKind(nextKind);
    setFields(nextFields);
    setError(null);
    scheduleDraftWrite({ ...draft, kind: nextKind, ...nextFields });
  };

  const setField = (key: keyof CaptureFields, value: string) => {
    if (key === 'term') {
      setTermInferred(false);
    }
    edit(kind, { ...fields, [key]: value });
  };

  const save = async () => {
    if (draft === null || status !== 'ready') {
      return;
    }
    const blank = blankFieldMessage(kind, fields);
    if (blank !== null) {
      setError(blank);
      return;
    }
    // A draft write landing after the save would bring back the draft the save just cleared.
    if (writeTimer.current !== null) {
      clearTimeout(writeTimer.current);
      writeTimer.current = null;
    }
    await pendingWrite.current;

    setStatus('saving');
    setError(null);
    const next: CaptureDraft = { ...draft, kind, ...fields };
    try {
      const response = await api.save(next);
      if (response.ok) {
        setStatus('saved');
        setTimeout(api.close, CLOSE_AFTER_SAVE_MS);
        return;
      }
      setError(response.reason);
    } catch (saveError) {
      logger.error('Could not send the capture to Cuewise', saveError);
      setError('Could not save. Please try again.');
    }
    setStatus('ready');
    scheduleDraftWrite(next);
  };

  const saveOnEnter = (event: React.KeyboardEvent) => {
    if (isPlainEnter(event)) {
      event.preventDefault();
      void save();
    }
  };

  const saveOnEnterNeverBreakLine = (event: React.KeyboardEvent) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) {
      return;
    }
    event.preventDefault();
    if (!event.shiftKey) {
      void save();
    }
  };

  const saveOnModEnter = (event: React.KeyboardEvent) => {
    if (isModEnter(event)) {
      event.preventDefault();
      void save();
    }
  };

  if (status === 'loading' || draft === null) {
    return <main className="w-[360px] p-4" aria-busy="true" />;
  }

  const origin = describeOrigin(draft);
  const busy = status !== 'ready';

  return (
    <main className="group w-[360px] space-y-3 p-4 text-primary selection:bg-primary-500/40">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {onBack && (
            <button
              type="button"
              onClick={() => {
                if (writeTimer.current !== null) {
                  clearTimeout(writeTimer.current);
                  writeTimer.current = null;
                }
                onBack(draft === null ? null : { ...draft, kind, ...fields });
              }}
              disabled={busy}
              aria-label="Back"
              title="Back"
              className="-ml-1 rounded-md p-1 text-secondary transition-colors hover:bg-surface-variant hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <h1 className="text-sm font-semibold">Save to Cuewise</h1>
        </div>
        <Segmented value={kind} options={KIND_OPTIONS} onChange={(next) => edit(next, fields)} />
      </div>

      <div className={CARD_CLASS}>
        {kind === 'concept' ? (
          <>
            <textarea
              aria-label="Term"
              aria-multiline={false}
              ref={termRef}
              rows={1}
              className={cn(FIELD_CLASS, 'text-2xl leading-tight tracking-tight')}
              value={fields.term}
              placeholder="What is this called?"
              onChange={(event) => setField('term', event.target.value.replace(/\s*\n\s*/g, ' '))}
              onKeyDown={saveOnEnterNeverBreakLine}
            />
            <div className={RULE_CLASS} />
            <textarea
              aria-label="Definition"
              data-mod-enter
              className={cn(FIELD_CLASS, LONG_FIELD_CLASS, 'min-h-[3lh] text-base leading-relaxed')}
              value={fields.definition}
              placeholder="What does it mean?"
              onChange={(event) => setField('definition', event.target.value)}
              onKeyDown={saveOnModEnter}
            />
          </>
        ) : (
          <>
            <textarea
              aria-label="Quote"
              data-mod-enter
              className={cn(FIELD_CLASS, LONG_FIELD_CLASS, 'min-h-[2lh] text-lg leading-relaxed')}
              value={fields.quoteText}
              placeholder="The words worth keeping"
              onChange={(event) => setField('quoteText', event.target.value)}
              onKeyDown={saveOnModEnter}
            />
            <div className={RULE_CLASS} />
            <div className="flex items-baseline gap-2 text-sm">
              <span aria-hidden="true" className="text-secondary">
                —
              </span>
              <input
                aria-label="Author"
                ref={authorRef}
                className={cn(FIELD_CLASS, 'w-auto min-w-0 flex-1 font-sans font-normal')}
                value={fields.author}
                placeholder="Unknown"
                onChange={(event) => setField('author', event.target.value)}
                onKeyDown={saveOnEnter}
              />
            </div>
          </>
        )}
        {origin && <p className={ORIGIN_CLASS}>{origin}</p>}
      </div>

      {error && (
        <p role="alert" className="text-xs text-error">
          {error}
        </p>
      )}

      <Button
        type="button"
        className={cn(
          'h-9 w-full gap-2 text-sm',
          status === 'saved' ? SAVED_CLASS : onGlass && SAVE_ON_FLAT_GLASS_CLASS
        )}
        disabled={busy}
        onClick={() => void save()}
      >
        {status === 'saved' ? (
          <>
            <Check className="h-4 w-4" aria-hidden="true" />
            Saved
          </>
        ) : (
          <>
            Save
            <span aria-hidden="true" className="flex items-center gap-0.5 text-xs opacity-70">
              <span className={MOD_KEY_CLASS}>
                {isMacPlatform() ? <Command className="h-3.5 w-3.5" /> : 'Ctrl'}
              </span>
              <CornerDownLeft className="h-3.5 w-3.5" />
            </span>
          </>
        )}
      </Button>
    </main>
  );
};
