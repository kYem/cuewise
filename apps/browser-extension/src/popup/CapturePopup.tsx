import { Segmented } from '@cuewise/app/setting-controls';
import { useSettingsStore } from '@cuewise/app/settings-store';
import { describeCapturedPage, logger } from '@cuewise/shared';
import { Button, cn, Input, Label, Textarea } from '@cuewise/ui';
import { Check, Command, CornerDownLeft } from 'lucide-react';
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
const BARE_FIELD_CLASS = 'rounded-none border-0 bg-transparent p-0 font-display font-medium';
const RULED_CLASS = 'border-b border-border pb-3';
const GROWING_CLASS = 'field-sizing-content max-h-56 [scrollbar-width:thin]';
const SAVE_ON_FLAT_GLASS_CLASS =
  'bg-white/90 text-slate-900 hover:bg-white focus-visible:ring-white';
const SAVED_CLASS = 'bg-success text-white hover:bg-success disabled:opacity-100';
const ORIGIN_CLASS = 'mt-3 truncate font-sans text-xs text-secondary';
const IS_MAC = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);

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
}

export const CapturePopup: React.FC<CapturePopupProps> = ({ api = chromeCapturePopupApi }) => {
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
  const [enterBreaksLine, setEnterBreaksLine] = useState(false);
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

  const saveOnEnterWithoutLineBreak = (event: React.KeyboardEvent) => {
    saveOnEnter(event);
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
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
    <main className="w-[360px] space-y-3 p-4 text-primary selection:bg-primary-500/40">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-sm font-semibold">Save to Cuewise</h1>
        <Segmented value={kind} options={KIND_OPTIONS} onChange={(next) => edit(next, fields)} />
      </div>

      <div className={CARD_CLASS}>
        {kind === 'concept' ? (
          <>
            <Label htmlFor="capture-term" className="sr-only">
              Term
            </Label>
            <Textarea
              id="capture-term"
              ref={termRef}
              rows={1}
              aria-multiline={false}
              className={cn(
                BARE_FIELD_CLASS,
                RULED_CLASS,
                'field-sizing-content text-2xl leading-tight tracking-tight'
              )}
              value={fields.term}
              placeholder="What is this called?"
              onChange={(event) => setField('term', event.target.value.replace(/\s*\n\s*/g, ' '))}
              onKeyDown={saveOnEnterWithoutLineBreak}
            />
            <Label htmlFor="capture-definition" className="sr-only">
              Definition
            </Label>
            <Textarea
              id="capture-definition"
              className={cn(
                BARE_FIELD_CLASS,
                GROWING_CLASS,
                'mt-3 min-h-[3lh] text-base leading-relaxed'
              )}
              value={fields.definition}
              onFocus={() => setEnterBreaksLine(true)}
              onBlur={() => setEnterBreaksLine(false)}
              placeholder="What does it mean?"
              onChange={(event) => setField('definition', event.target.value)}
              onKeyDown={saveOnModEnter}
            />
          </>
        ) : (
          <>
            <Label htmlFor="capture-quote" className="sr-only">
              Quote
            </Label>
            <Textarea
              id="capture-quote"
              className={cn(BARE_FIELD_CLASS, GROWING_CLASS, 'min-h-[2lh] text-lg leading-relaxed')}
              value={fields.quoteText}
              onFocus={() => setEnterBreaksLine(true)}
              onBlur={() => setEnterBreaksLine(false)}
              placeholder="The words worth keeping"
              onChange={(event) => setField('quoteText', event.target.value)}
              onKeyDown={saveOnModEnter}
            />
            <div className="mt-3 flex items-baseline gap-2 border-t border-border pt-3">
              <span aria-hidden="true" className="text-sm text-secondary">
                —
              </span>
              <Label htmlFor="capture-author" className="sr-only">
                Author
              </Label>
              <Input
                id="capture-author"
                ref={authorRef}
                className={cn(BARE_FIELD_CLASS, 'font-sans text-sm font-normal')}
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
        {status === 'saved' && <Check className="h-4 w-4" aria-hidden="true" />}
        {status === 'saved' ? 'Saved' : 'Save'}
        {status !== 'saved' && (
          <span aria-hidden="true" className="flex items-center gap-0.5 text-xs opacity-70">
            {enterBreaksLine && (IS_MAC ? <Command className="h-3.5 w-3.5" /> : 'Ctrl')}
            <CornerDownLeft className="h-3.5 w-3.5" />
          </span>
        )}
      </Button>
    </main>
  );
};
