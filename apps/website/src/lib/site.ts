export const SITE = {
  name: 'Cuewise',
  url: 'https://cuewise.app',
  storeUrl: 'https://chromewebstore.google.com/detail/cuewise/abjkbnhoepcnmbabflkedbapbldnpkbf',
  githubUrl: 'https://github.com/kYem/cuewise',
  githubIssuesUrl: 'https://github.com/kYem/cuewise/issues',
  githubDiscussionsUrl: 'https://github.com/kYem/cuewise/discussions',
  supportEmail: 'support@cuewise.app',
  privacyEmail: 'privacy@cuewise.app',
  defaultDescription:
    "A free, private new tab for Chrome: today's goals, a focus timer, reminders, and flashcards that come back when it's time to review them.",
} as const;

/**
 * The store listing tagged with the page it is linked from. The Chrome Web Store dashboard breaks
 * listing views down by exactly these three parameters.
 */
export function storeLink(pathname: string): string {
  const url = new URL(SITE.storeUrl);
  url.searchParams.set('utm_source', 'cuewise.app');
  url.searchParams.set('utm_medium', 'website');
  url.searchParams.set('utm_campaign', pathname.split('/').filter(Boolean).join('-') || 'home');
  return url.toString();
}
