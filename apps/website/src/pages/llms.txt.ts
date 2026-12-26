import type { APIRoute } from 'astro';
import { FEATURES } from '../lib/features';
import { INTEGRATIONS } from '../lib/integrations';
import { SITE } from '../lib/site';
import { STUDENTS } from '../lib/students';

const link = (path: string, name: string, note: string) =>
  `- [${name}](${SITE.url}${path}): ${note}`;

const body = [
  '# Cuewise',
  '',
  `> ${SITE.defaultDescription}`,
  '',
  'Cuewise is a new-tab extension for Chrome, Edge, Brave and other Chromium browsers, with a macOS app. Everything is free: no paid tier, no account, local-first storage, no analytics, open source with signed releases. Cloud Sync is optional, off by default and end-to-end encrypted. It does not support Firefox, Safari, or languages other than English.',
  '',
  '## Product',
  '',
  link('/', 'Home', 'Features and a live demo of the released extension'),
  link('/for-students/', 'For students', STUDENTS.summary),
  link('/whats-new/', "What's new", 'Every release, in plain language'),
  link(
    '/support/',
    'Support & FAQ',
    'Installation, supported browsers, privacy and troubleshooting'
  ),
  `- [Chrome Web Store](${SITE.storeUrl}): Install the extension`,
  `- [Source code](${SITE.githubUrl}): The open-source repository`,
  '',
  '## Features',
  '',
  link('/features/', 'Features', "What's inside Cuewise"),
  ...FEATURES.map((f) => link(`/features/${f.slug}/`, f.name, f.summary)),
  '',
  '## Integrations',
  '',
  link('/integrations/', 'Integrations', 'Tools Cuewise connects to'),
  ...INTEGRATIONS.map((i) =>
    link(
      `/integrations/${i.slug}/`,
      i.name,
      i.status === 'live' ? i.summary : `Coming soon. ${i.summary}`
    )
  ),
  '',
  '## Comparisons',
  '',
  link('/cuewise-vs-momentum/', 'Cuewise vs Momentum', 'Feature, pricing and privacy comparison'),
  link(
    '/cuewise-vs-bonjourr/',
    'Cuewise vs Bonjourr',
    'Productivity features against a minimalist new tab'
  ),
  link('/cuewise-vs-tabliss/', 'Cuewise vs Tabliss', 'A maintained alternative to Tabliss'),
  link('/cuewise-vs-mue/', 'Cuewise vs Mue', 'Goals and focus tools against a Momentum-style look'),
  link(
    '/momentum-alternatives/',
    'Momentum alternatives',
    'Six free alternatives to the Momentum new tab extension, by need and browser'
  ),
  link('/tabliss-alternatives/', 'Tabliss alternatives', 'Maintained replacements for Tabliss'),
  '',
  '## Blog',
  '',
  link(
    '/blog/festive-backgrounds/',
    'Festive backgrounds for your new tab',
    'Cuewise 1.32: Festive and Drawn backgrounds, simpler Insights and inbox actions'
  ),
  link(
    '/blog/whats-new-autumn-2026/',
    "What's new in Cuewise this autumn",
    'Capture, spaced-repetition review on breaks, focus heatmap and inbox alerts'
  ),
  link(
    '/blog/resend-inbox-notifications/',
    'Resend inbox notifications in Chrome and on your Mac',
    'Notifications for a Resend inbox in Chrome and on macOS'
  ),
  link(
    '/blog/securing-cuewise-releases/',
    "How we secure Cuewise's releases",
    'Locked-down, signed release builds'
  ),
  '',
  '## Optional',
  '',
  link('/privacy/', 'Privacy Policy', 'What data Cuewise keeps and where'),
  link('/terms/', 'Terms of Service', 'Terms of use'),
  '',
].join('\n');

export const GET: APIRoute = () =>
  new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
