import type { ColorTheme } from '@cuewise/shared';

const W = 1920;
const H = 1080;
const DATA_URL_PREFIX = 'data:image/svg+xml,';
const MARKER = 'data-cuewise="drawn"';

export type DrawnVariant = 'dusk' | 'night';

interface DuskPalette {
  title: string;
  sky: [string, string, string, string];
  glow: string;
  sun: string;
  haze: string;
  ridges: [string, string, string, string, string];
}

interface NightPalette {
  title: string;
  sky: [string, string, string];
  aurora: [string, string];
  ridges: [string, string, string];
}

const DUSK: Record<ColorTheme, DuskPalette> = {
  purple: {
    title: 'Violet dusk',
    sky: ['#2a1d55', '#6f4a99', '#d58f93', '#f7c59b'],
    glow: '#ffe6bf',
    sun: '#fff0d6',
    haze: '#f3c7c0',
    ridges: ['#9b7cc0', '#71539a', '#4a3570', '#2d2049', '#170f29'],
  },
  forest: {
    title: 'Pine valley',
    sky: ['#1d3b3a', '#4f7a63', '#c9b77f', '#f4d9a0'],
    glow: '#fff1c7',
    sun: '#fff6dc',
    haze: '#e6e2b8',
    ridges: ['#7fa588', '#557f63', '#365a45', '#1f3b2c', '#0f2018'],
  },
  rose: {
    title: 'Rose evening',
    sky: ['#3d1a3a', '#9a4a72', '#ec9a9a', '#fbd2b0'],
    glow: '#ffe4cf',
    sun: '#fff2e4',
    haze: '#f8c9c9',
    ridges: ['#c07f9a', '#97577a', '#6c3a5a', '#45213b', '#22101f'],
  },
  glass: {
    title: 'Slate dawn',
    sky: ['#1b2433', '#4a5b75', '#a8b3c4', '#e3e6ea'],
    glow: '#f4f6fa',
    sun: '#fbfcfe',
    haze: '#d4dae3',
    ridges: ['#7d8899', '#5a6577', '#3d4656', '#252b37', '#12161e'],
  },
};

const NIGHT: Record<ColorTheme, NightPalette> = {
  purple: {
    title: 'Starlit ridges',
    sky: ['#050818', '#18163c', '#3a2a62'],
    aurora: ['#a78bfa', '#f0abfc'],
    ridges: ['#1b1b3d', '#121330', '#090a1c'],
  },
  forest: {
    title: 'Northern lights',
    sky: ['#03100d', '#0e2a26', '#1f4a3c'],
    aurora: ['#6ee7b7', '#a7f3d0'],
    ridges: ['#13302a', '#0c211c', '#05110e'],
  },
  rose: {
    title: 'Rose night',
    sky: ['#120612', '#2f1230', '#5a2448'],
    aurora: ['#f9a8d4', '#fbcfe8'],
    ridges: ['#2e1530', '#1f0d21', '#100611'],
  },
  glass: {
    title: 'Clear night',
    sky: ['#04060b', '#131a28', '#2a3446'],
    aurora: ['#93c5fd', '#e0e7ff'],
    ridges: ['#1a2130', '#111723', '#080b12'],
  },
};

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ridgePath(random: () => number, base: number, amp: number, freq: number): string {
  const phase = [random() * 6.28, random() * 6.28, random() * 6.28];
  let d = `M0 ${H}`;
  for (let x = 0; x <= W; x += 8) {
    const y =
      base -
      amp *
        (0.55 * Math.sin(x * freq + phase[0]) +
          0.28 * Math.sin(x * freq * 2.3 + phase[1]) +
          0.12 * Math.abs(Math.sin(x * freq * 4.7 + phase[2])));
    d += ` L${x} ${y.toFixed(1)}`;
  }
  return `${d} L${W} ${H} Z`;
}

function duskScene(palette: DuskPalette, random: () => number): string {
  // Off to one side: the middle of the page sits under the Today's Focus card.
  const side = random() < 0.5 ? 0.12 : 0.7;
  const sunX = Math.round(W * (side + random() * 0.18));
  const sunY = Math.round(H * (0.32 + random() * 0.08));
  const layers: [number, number, number][] = [
    [660, 130, 0.0028],
    [750, 105, 0.0039],
    [835, 85, 0.0055],
    [915, 65, 0.0076],
    [995, 45, 0.0105],
  ];
  const ridges = layers
    .map(([base, amp, freq], i) => {
      const blur = i < 2 ? ' filter="url(#far)"' : '';
      const haze =
        i < 3
          ? `<rect x="0" y="${base - 55}" width="${W}" height="190" fill="url(#haze)" opacity="${0.5 - i * 0.08}"/>`
          : '';
      return `<path d="${ridgePath(random, base, amp, freq)}" fill="${palette.ridges[i]}"${blur}/>${haze}`;
    })
    .join('');
  const [s0, s1, s2, s3] = palette.sky;
  return `<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s0}"/><stop offset="0.42" stop-color="${s1}"/><stop offset="0.68" stop-color="${s2}"/><stop offset="0.86" stop-color="${s3}"/></linearGradient>
<radialGradient id="glow" cx="${sunX / W}" cy="${sunY / H}" r="0.42"><stop offset="0" stop-color="${palette.glow}" stop-opacity="0.85"/><stop offset="1" stop-color="${palette.glow}" stop-opacity="0"/></radialGradient>
<linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${palette.haze}" stop-opacity="0"/><stop offset="0.5" stop-color="${palette.haze}" stop-opacity="0.35"/><stop offset="1" stop-color="${palette.haze}" stop-opacity="0"/></linearGradient>
<filter id="far"><feGaussianBlur stdDeviation="1.2"/></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<rect width="${W}" height="${H}" fill="url(#glow)"/>
<circle cx="${sunX}" cy="${sunY}" r="54" fill="${palette.sun}"/>
${ridges}`;
}

function nightScene(palette: NightPalette, random: () => number): string {
  let stars = '';
  for (let i = 0; i < 260; i++) {
    const x = (random() * W).toFixed(0);
    const y = (random() * 740).toFixed(0);
    const r = (0.6 + random() * 1.6).toFixed(1);
    stars += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${(0.35 + random() * 0.6).toFixed(2)}"/>`;
  }
  const ridges = (
    [
      [800, 150, 0.0025],
      [900, 100, 0.0042],
      [995, 60, 0.0075],
    ] as const
  )
    .map(
      ([base, amp, freq], i) =>
        `<path d="${ridgePath(random, base, amp, freq)}" fill="${palette.ridges[i]}"/>`
    )
    .join('');
  const tilt = Math.round(-14 - random() * 20);
  const [s0, s1, s2] = palette.sky;
  return `<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s0}"/><stop offset="0.55" stop-color="${s1}"/><stop offset="0.8" stop-color="${s2}"/></linearGradient>
<filter id="soft"><feGaussianBlur stdDeviation="55"/></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<ellipse cx="1010" cy="350" rx="830" ry="120" fill="${palette.aurora[0]}" opacity="0.22" filter="url(#soft)" transform="rotate(${tilt} 1010 350)"/>
<ellipse cx="830" cy="430" rx="400" ry="80" fill="${palette.aurora[1]}" opacity="0.14" filter="url(#soft)" transform="rotate(${tilt} 830 430)"/>
${stars}
${ridges}`;
}

/** A layered-ridge landscape as SVG, the same seed always drawing the same scene. */
export function drawnSceneSvg(theme: ColorTheme, variant: DrawnVariant, seed: number): string {
  const random = seededRandom(seed);
  const title = variant === 'night' ? NIGHT[theme].title : DUSK[theme].title;
  const body =
    variant === 'night' ? nightScene(NIGHT[theme], random) : duskScene(DUSK[theme], random);
  return `<svg xmlns="http://www.w3.org/2000/svg" ${MARKER} data-look="${theme}-${variant}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><title>${title}</title>${body}</svg>`;
}

export function drawnArtUrl(theme: ColorTheme, variant: DrawnVariant, seed: number): string {
  // Parentheses too: the URL goes into an unquoted CSS url(), which a bare ")" would end.
  const encoded = encodeURIComponent(drawnSceneSvg(theme, variant, seed));
  return DATA_URL_PREFIX + encoded.replaceAll('(', '%28').replaceAll(')', '%29');
}

export function isDrawnArtUrl(url: string): boolean {
  return url.startsWith(DATA_URL_PREFIX) && url.includes(encodeURIComponent(MARKER));
}

/** The scene's caption, read back from its <title>; null for any other URL. */
export function getDrawnArtTitle(url: string): string | null {
  if (!isDrawnArtUrl(url)) {
    return null;
  }
  return /<title>([^<]+)<\/title>/.exec(decodeURIComponent(url))?.[1] ?? null;
}

const COLOR_THEMES: readonly ColorTheme[] = ['purple', 'forest', 'rose', 'glass'];

function pageLook(): { shown: ColorTheme; variant: DrawnVariant } {
  const root = globalThis.document?.documentElement;
  const shown = COLOR_THEMES.find((t) => t === root?.getAttribute('data-theme')) ?? 'glass';
  return { shown, variant: root?.classList.contains('dark') ? 'night' : 'dusk' };
}

/**
 * Tinted to the colour theme the page shows. Glass is the one theme the home page puts a
 * background behind, and it has no colour of its own, so it gets any palette.
 */
export function randomDrawnArtUrl(random: () => number = Math.random): string {
  const { shown, variant } = pageLook();
  const palette =
    shown === 'glass'
      ? (COLOR_THEMES[Math.floor(random() * COLOR_THEMES.length)] ?? 'glass')
      : shown;
  return drawnArtUrl(palette, variant, Math.floor(random() * 2 ** 31));
}

/** Whether a saved scene still suits the page, so a switch to dark mode isn't left showing dusk. */
export function drawnArtFitsPage(url: string): boolean {
  const look = /data-look="([a-z]+)-([a-z]+)"/.exec(decodeURIComponent(url));
  if (look === null) {
    return false;
  }
  const { shown, variant } = pageLook();
  return look[2] === variant && (shown === 'glass' || look[1] === shown);
}
