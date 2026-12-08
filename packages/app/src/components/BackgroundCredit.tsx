import { RefreshCw } from 'lucide-react';
import type React from 'react';
import { getDrawnArtTitle } from '../utils/drawn-art';
import { getHostedArtTitle } from '../utils/hosted-art';
import { getPhotoCredit, isCuratedUrl } from '../utils/unsplash';

interface BackgroundCreditProps {
  imageUrl: string | null;
  onRefresh: () => void;
  isRefreshing?: boolean;
}

const LINK_CLASS = 'underline underline-offset-2 hover:text-white transition-colors';

// Padding, not margin, holds the panel off the credit line: the gap has to belong to a
// hovered element or the pointer loses :hover crossing it and the links go unreachable.
// The exit delay covers the rest — a fast diagonal out and back keeps the panel up.
const PANEL_CLASS = [
  'pointer-events-none absolute bottom-full left-0 pb-2',
  'opacity-0 transition-opacity duration-150 delay-300',
  'group-hover:pointer-events-auto group-hover:opacity-100 group-hover:delay-0',
  // Keyboard focus only: a mouse click through to Unsplash focuses the link, and plain
  // focus-within would leave the panel pinned open on return to the tab.
  'group-has-[:focus-visible]:pointer-events-auto group-has-[:focus-visible]:opacity-100',
  'group-has-[:focus-visible]:delay-0',
].join(' ');

const CHIP_CLASS = [
  'whitespace-nowrap rounded-lg border border-white/10 bg-black/70',
  'px-2.5 py-1.5 text-white/80 shadow-lg backdrop-blur-md',
].join(' ');

/** Captions our own background (hosted art by title, photos via PhotoCaption) and offers a fresh one. */
export const BackgroundCredit: React.FC<BackgroundCreditProps> = ({
  imageUrl,
  onRefresh,
  isRefreshing = false,
}) => {
  // A user's own image gets no credit line and no refresh — neither belongs to us to offer.
  if (imageUrl === null || !isCuratedUrl(imageUrl)) {
    return null;
  }

  const artTitle = getHostedArtTitle(imageUrl) ?? getDrawnArtTitle(imageUrl);
  return (
    // Bottom-left: the reminders button owns the bottom-right corner and would eat the clicks.
    // `group` drives the hover/focus reveal of the byline behind the location.
    <div className="group fixed bottom-3 left-3 z-30 flex items-center gap-3 text-xs text-white/60">
      {artTitle !== null ? <p>{artTitle}</p> : <PhotoCaption url={imageUrl} />}
      <button
        type="button"
        onClick={onRefresh}
        disabled={isRefreshing}
        aria-label="New background"
        title="New background"
        className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-white/50"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
      </button>
    </div>
  );
};

/**
 * One short line, the place the photo was taken or else the photographer, with the full
 * Unsplash byline in a hover/focus popover. Never guesses either.
 */
const PhotoCaption: React.FC<{ url: string }> = ({ url }) => {
  const credit = getPhotoCredit(url);
  const byline =
    credit.photographer !== null && credit.photographerUrl !== null ? (
      <>
        Photo by{' '}
        <a
          href={credit.photographerUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK_CLASS}
        >
          {credit.photographer}
        </a>{' '}
        on{' '}
        <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
          Unsplash
        </a>
      </>
    ) : (
      <>
        Photo from{' '}
        <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
          Unsplash
        </a>
      </>
    );

  return (
    // The byline floats above the row rather than expanding it: revealing it inline
    // shoved the refresh button sideways on every hover.
    <div className="relative">
      <p>{credit.location ?? credit.photographer ?? 'Unsplash'}</p>
      <div className={PANEL_CLASS}>
        <div className={CHIP_CLASS}>{byline}</div>
      </div>
    </div>
  );
};
