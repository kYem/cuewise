(() => {
  const W = 1440;
  const H = 810;

  const ICONS = {
    Flag: ['M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z', 'M4 22v-7'],
    Timer: ['M10 2h4', 'M12 14l3-3', 'c12,14,8'],
    Settings: [
      'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z',
      'c12,12,3',
    ],
    Bell: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0'],
    BellRing: [
      'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9',
      'M10.3 21a1.94 1.94 0 0 0 3.4 0',
      'M22 8c0-2.3-.8-4.3-2-6',
      'M4 2C2.8 3.7 2 5.7 2 8',
    ],
    RefreshCw: [
      'M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8',
      'M21 3v5h-5',
      'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16',
      'M8 16H3v5',
    ],
    RotateCw: ['M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8', 'M21 3v5h-5'],
    Heart: [
      'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z',
    ],
    EyeOff: [
      'M10.73 5.07a10.7 10.7 0 0 1 11.2 6.58 1 1 0 0 1 0 .7 10.7 10.7 0 0 1-1.44 2.49',
      'M14.08 14.16a3 3 0 0 1-4.24-4.24',
      'M17.48 17.5a10.75 10.75 0 0 1-15.42-5.15 1 1 0 0 1 0-.7 10.75 10.75 0 0 1 4.45-5.14',
      'm2 2 20 20',
    ],
    Eye: [
      'M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0',
      'c12,12,3',
    ],
    Filter: ['M22 3H2l8 9.46V19l4 2v-8.54z'],
    ChevronLeft: ['m15 18-6-6 6-6'],
    ChevronRight: ['m9 18 6-6-6-6'],
    ChevronDown: ['m6 9 6 6 6-6'],
    ChevronUp: ['m18 15-6-6-6 6'],
    Target: ['c12,12,10', 'c12,12,6', 'c12,12,2'],
    Plus: ['M5 12h14', 'M12 5v14'],
    Check: ['M20 6 9 17l-5-5'],
    Play: ['M6 3v18l14-9z'],
    Pause: ['r6,4,4,16,1', 'r14,4,4,16,1'],
    RotateCcw: ['M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5'],
    SkipForward: ['M6 4l10 8-10 8z', 'M20 4v16'],
    Maximize2: ['M15 3h6v6', 'M9 21H3v-6', 'm21 3-7 7', 'm3 21 7-7'],
    Minimize2: ['m14 10 7-7', 'M20 10h-6V4', 'm3 21 7-7', 'M4 14h6v6'],
    Music: ['M9 18V5l12-2v13', 'c6,18,3', 'c18,16,3'],
    CloudRain: [
      'M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242',
      'M16 14v6',
      'M8 14v6',
      'M12 16v6',
    ],
    TreePine: [
      'm17 14 3 3.3a1 1 0 0 1-.7 1.7H4.7a1 1 0 0 1-.7-1.7L7 14h-.3a1 1 0 0 1-.7-1.7L9 9h-.2A1 1 0 0 1 8 7.3L12 3l4 4.3a1 1 0 0 1-.8 1.7H15l3 3.3a1 1 0 0 1-.7 1.7H17Z',
      'M12 22v-3',
    ],
    Coffee: [
      'M10 2v2',
      'M14 2v2',
      'M6 2v2',
      'M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1',
    ],
    Waves: [
      'M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1',
      'M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1',
      'M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1',
    ],
    Radio: [
      'M4.9 19.1C1 15.2 1 8.8 4.9 4.9',
      'M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5',
      'c12,12,2',
      'M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5',
      'M19.1 4.9C23 8.8 23 15.1 19.1 19',
    ],
    Wind: [
      'M12.8 19.6A2 2 0 1 0 14 16H2',
      'M17.5 8a2.5 2.5 0 1 1 2 4H2',
      'M9.8 4.4A2 2 0 1 1 11 8H2',
    ],
    BarChart3: ['M3 3v16a2 2 0 0 0 2 2h16', 'M18 17V9', 'M13 17V5', 'M8 17v-3'],
    Flame: [
      'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z',
    ],
    TrendingUp: ['M16 7h6v6', 'm22 7-8.5 8.5-5-5L2 17'],
    Clock: ['c12,12,10', 'M12 6v6l4 2'],
    Calendar: ['M8 2v4', 'M16 2v4', 'r3,4,18,18,2', 'M3 10h18'],
    ArrowLeft: ['m12 19-7-7 7-7', 'M19 12H5'],
    ArrowRight: ['M5 12h14', 'm12 5 7 7-7 7'],
    X: ['M18 6 6 18', 'M6 6l12 12'],
    Sun: [
      'c12,12,4',
      'M12 2v2',
      'M12 20v2',
      'm4.93 4.93 1.41 1.41',
      'm17.66 17.66 1.41 1.41',
      'M2 12h2',
      'M20 12h2',
      'm6.34 17.66-1.41 1.41',
      'm19.07 4.93-1.41 1.41',
    ],
    Moon: ['M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'],
    SunMoon: [
      'M12 8a2.83 2.83 0 0 0 4 4 4 4 0 1 1-4-4',
      'M12 2v2',
      'M12 20v2',
      'm4.9 4.9 1.4 1.4',
      'm17.7 17.7 1.4 1.4',
      'M2 12h2',
      'M20 12h2',
      'm6.3 17.7-1.4 1.4',
      'm19.1 4.9-1.4 1.4',
    ],
    Monitor: ['r2,3,20,14,2', 'M8 21h8', 'M12 17v4'],
    Brain: [
      'M12 18V5',
      'M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4',
      'M17.598 6.5A3 3 0 1 0 12 5a3 3 0 1 0-5.598 1.5',
      'M17.997 5.125a4 4 0 0 1 2.526 5.77',
      'M18 18a4 4 0 0 0 2-7.464',
      'M19.967 17.483A4 4 0 1 1 12 18a4 4 0 1 1-7.967-.517',
      'M6 18a4 4 0 0 1-2-7.464',
      'M6.003 5.125a4 4 0 0 0-2.526 5.77',
    ],
    Image: ['r3,3,18,18,2', 'c9,9,2', 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21'],
    Lock: ['r3,11,18,11,2', 'M7 11V7a5 5 0 0 1 10 0v4'],
    Search: ['c11,11,8', 'm21 21-4.3-4.3'],
    Mail: ['r2,4,20,16,2', 'm22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7'],
    FileText: [
      'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z',
      'M14 2v4a2 2 0 0 0 2 2h4',
      'M16 13H8',
      'M16 17H8',
    ],
    BookMarked: [
      'M10 2v8l3-3 3 3V2',
      'M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20',
    ],
    Chrome: ['c12,12,10', 'c12,12,4', 'M21.17 8H12', 'M3.95 6.06 8.54 14', 'M10.88 21.94 15.46 14'],
    SquarePen: [
      'M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7',
      'M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z',
    ],
    Blocks: [
      'r14,3,7,7,1',
      'M10 21V8a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5a1 1 0 0 0-1-1H3',
    ],
    SlidersHorizontal: [
      'M21 4h-7',
      'M10 4H3',
      'M21 12h-9',
      'M8 12H3',
      'M21 20h-5',
      'M12 20H3',
      'M14 2v4',
      'M8 10v4',
      'M16 18v4',
    ],
    Pin: [
      'M12 17v5',
      'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z',
    ],
    ListChecks: ['m3 17 2 2 4-4', 'm3 7 2 2 4-4', 'M13 6h8', 'M13 12h8', 'M13 18h8'],
    Briefcase: ['M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16', 'r2,6,20,14,2'],
    AlarmClock: [
      'c12,13,8',
      'M12 9v4l2 2',
      'M5 3 2 6',
      'm22 6-3-3',
      'M6.38 18.7 4 21',
      'M17.64 18.67 20 21',
    ],
    Users: [
      'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
      'c9,7,4',
      'M22 21v-2a4 4 0 0 0-3-3.87',
      'M16 3.13a4 4 0 0 1 0 7.75',
    ],
    PanelRight: ['r3,3,18,18,2', 'M15 3v18'],
    PictureInPicture2: [
      'M21 9V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10c0 1.1.9 2 2 2h4',
      'r12,13,10,7,2',
    ],
    Bed: ['M2 4v16', 'M2 8h18a2 2 0 0 1 2 2v10', 'M2 17h20', 'M6 8v9'],
    Repeat: [
      'm17 2 4 4-4 4',
      'M3 11v-1a4 4 0 0 1 4-4h14',
      'm7 22-4-4 4-4',
      'M21 13v1a4 4 0 0 1-4 4H3',
    ],
    Award: ['c12,8,6', 'M15.477 12.89 17 22l-5-3-5 3 1.523-9.11'],
  };

  const iconSvg = (name, size, width) => {
    const parts = (ICONS[name] || []).map((d) => {
      if (d.startsWith('c')) {
        const [cx, cy, r] = d.slice(1).split(',');
        return `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
      }
      if (d.startsWith('r')) {
        const [x, y, w, h, rx] = d.slice(1).split(',');
        return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;
      }
      return `<path d="${d}"/>`;
    });
    return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${parts.join('')}</svg>`;
  };

  const hydrateIcons = (root) => {
    for (const node of root.querySelectorAll('i.ic[data-i]')) {
      node.innerHTML = iconSvg(node.dataset.i, Number(node.dataset.s || 20), node.dataset.w || 2);
    }
  };

  const setIcon = (node, name, size) => {
    if (node.dataset.i !== name) {
      node.dataset.i = name;
      node.innerHTML = iconSvg(name, size, 2);
    }
  };

  const $ = (id) => document.getElementById(id);
  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  const lerp = (a, b, x) => a + (b - a) * x;
  const outCubic = (x) => 1 - (1 - x) ** 3;
  const inCubic = (x) => x ** 3;
  const inOutCubic = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
  const outBack = (x) => {
    const c = 1.5;
    return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2;
  };
  const ramp = (t, t0, dur = 0.4, ease = outCubic) => ease(clamp01((t - t0) / dur));
  const window01 = (t, t0, t1, fade = 0.3) => ramp(t, t0, fade) * (1 - ramp(t, t1, fade));
  const bump = (t, t0, dur) => {
    const p = (t - t0) / dur;
    return p <= 0 || p >= 1 ? 0 : Math.sin(Math.PI * p);
  };
  const kf = (t, keys, ease = inOutCubic) => {
    if (t <= keys[0][0]) {
      return keys[0][1];
    }
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) {
        const [t0, v0] = keys[i - 1];
        const [t1, v1] = keys[i];
        const p = ease(clamp01((t - t0) / (t1 - t0)));
        return Array.isArray(v0) ? v0.map((a, j) => lerp(a, v1[j], p)) : lerp(v0, v1, p);
      }
    }
    return keys[keys.length - 1][1];
  };
  const rng = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const mmss = (s) => {
    const r = Math.max(0, Math.floor(s));
    return `${String(Math.floor(r / 60)).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}`;
  };

  const T = {
    appStart: 9.4,
    newTab: 11.0,
    homeIn: 11.15,
    zoomGoals: 12.9,
    inputClick: 14.7,
    typeStart: 14.95,
    keyGap: 0.068,
    addClick: 17.1,
    check1: 18.3,
    check2: 19.3,
    panQuote: 20.3,
    refresh1: 22.1,
    heart: 23.6,
    refresh2: 24.7,
    zoomOut1: 25.5,
    pomoClick: 26.9,
    goalOpen: 28.0,
    goalPick: 28.8,
    tileClick: 29.8,
    soundsTab: 30.6,
    rainClick: 31.3,
    sndClose: 32.1,
    startClick: 32.9,
    expandClick: 34.6,
    escPress: 39.4,
    focusOut: 39.7,
    insightsNav: 40.8,
    advClick: 44.2,
    insBack: 47.9,
    remFire: 48.9,
    bellClick: 50.0,
    notifDone: 51.2,
    panelClose: 52.2,
    conceptIn: 52.8,
    revealClick: 54.4,
    goodClick: 56.2,
    conceptOut: 56.9,
    gearClick: 58.0,
    themeClick: 58.8,
    purple: 59.8,
    forest: 60.8,
    rose: 61.8,
    glass: 62.8,
    tpClose: 63.8,
    appEnd: 66.8,
    ctaClick: 74.0,
  };
  const TIMER_RATE = 40;
  const GOAL_TEXT = 'Finish the product demo';

  const CLICKS = [
    T.newTab,
    T.inputClick,
    T.addClick,
    T.check1,
    T.check2,
    T.refresh1,
    T.heart,
    T.refresh2,
    T.pomoClick,
    T.goalOpen,
    T.goalPick,
    T.tileClick,
    T.soundsTab,
    T.rainClick,
    T.sndClose,
    T.startClick,
    T.expandClick,
    T.insightsNav,
    T.advClick,
    T.insBack,
    T.bellClick,
    T.notifDone,
    T.panelClose,
    T.revealClick,
    T.goodClick,
    T.gearClick,
    T.themeClick,
    T.purple,
    T.forest,
    T.rose,
    T.glass,
    T.tpClose,
    T.ctaClick,
  ];

  const CURSOR_START = { s: [1560, 1180] };
  const MOVES = [
    [10.0, 10.85, 'tab-plus'],
    [11.5, 12.6, { a: [1000, 420] }],
    [13.7, 14.55, 'goal-input'],
    [16.55, 17.0, 'goal-add'],
    [17.5, 18.15, 'chk-1'],
    [18.7, 19.15, 'chk-2'],
    [20.4, 21.9, 'q-refresh'],
    [22.9, 23.45, 'q-heart'],
    [24.1, 24.55, 'q-refresh'],
    [25.7, 26.75, 'nav-pomo'],
    [27.3, 27.85, 'phead'],
    [28.25, 28.65, 'gpick'],
    [29.1, 29.65, 'mini-tile'],
    [30.0, 30.45, 'tab-sounds'],
    [30.75, 31.15, 'tile-rain'],
    [31.5, 31.95, { a: [700, 640] }],
    [32.3, 32.75, 'pomo-start'],
    [33.7, 34.45, 'pomo-expand'],
    [35.0, 36.0, { s: [1760, 1000] }],
    [40.1, 40.65, 'pnav-insights'],
    [41.3, 42.4, { a: [900, 560] }],
    [43.5, 44.05, 'itab-adv'],
    [44.6, 45.6, { a: [1060, 640] }],
    [47.1, 47.75, 'ins-back'],
    [48.4, 49.85, 'bell'],
    [50.35, 51.05, 'notif-done'],
    [51.5, 52.05, { a: [760, 520] }],
    [53.3, 54.25, 'c-reveal'],
    [55.3, 56.05, 'cc-good'],
    [57.1, 57.85, 'nav-gear'],
    [58.2, 58.65, 'menu-theme'],
    [59.2, 59.65, 'sw-purple'],
    [60.3, 60.65, 'sw-forest'],
    [61.3, 61.65, 'sw-rose'],
    [62.3, 62.65, 'sw-glass'],
    [63.2, 63.65, 'tp-close'],
    [64.6, 66.0, { s: [1560, 1180] }],
    [72.9, 73.85, 'cta'],
    [75.2, 76.6, { s: [1560, 1180] }],
  ];
  const CURSOR_OPACITY = [
    [9.9, 0],
    [10.2, 1],
    [35.8, 1],
    [36.2, 0],
    [39.9, 0],
    [40.2, 1],
    [65.8, 1],
    [66.2, 0],
    [72.8, 0],
    [73.1, 1],
    [76.2, 1],
    [76.6, 0],
  ];

  const CAMERA = [
    [0, 1, 'center'],
    [T.zoomGoals, 1, 'center'],
    [T.zoomGoals + 1.3, 1.5, 'fcard'],
    [T.panQuote, 1.5, 'fcard'],
    [T.panQuote + 1.1, 1.45, 'quote'],
    [T.zoomOut1, 1.45, 'quote'],
    [T.zoomOut1 + 1.1, 1, 'center'],
    [T.pomoClick + 0.4, 1, 'center'],
    [T.goalOpen - 0.2, 1.38, [300, 350]],
    [T.startClick + 0.6, 1.38, [300, 350]],
    [T.expandClick - 0.2, 1, 'center'],
    [T.conceptIn, 1, 'center'],
    [T.revealClick - 0.4, 1.25, [720, 560]],
    [T.conceptOut, 1.25, [720, 560]],
    [T.conceptOut + 0.8, 1, 'center'],
  ];

  const PAGES = [
    [0, 'p-home'],
    [T.pomoClick + 0.1, 'p-pomo'],
    [T.expandClick + 0.1, 'p-focus'],
    [T.focusOut, 'p-pomo'],
    [T.insightsNav + 0.1, 'p-insights'],
    [T.insBack + 0.1, 'p-home'],
  ];

  const THEMES = [
    [0, 'glass'],
    [T.purple, 'purple'],
    [T.forest, 'forest'],
    [T.rose, 'rose'],
    [T.glass, 'glass'],
  ];
  const PALETTES = {
    glass: {
      text: [255, 255, 255, 1],
      text2: [255, 255, 255, 0.72],
      card: [10, 12, 24, 0.38],
      border: [255, 255, 255, 0.16],
      item: [255, 255, 255, 0.07],
      accent: [255, 255, 255, 1],
      accentText: [20, 20, 30, 1],
      btn: [0, 0, 0, 0.5],
      btnText: [255, 255, 255, 1],
      panel: [16, 20, 34, 0.94],
      tshadow: [0, 0, 0, 0.45],
    },
    purple: {
      text: [30, 22, 52, 1],
      text2: [104, 96, 124, 1],
      card: [255, 255, 255, 0.92],
      border: [124, 58, 237, 0.14],
      item: [250, 248, 255, 1],
      accent: [124, 58, 237, 1],
      accentText: [255, 255, 255, 1],
      btn: [124, 58, 237, 1],
      btnText: [255, 255, 255, 1],
      panel: [255, 255, 255, 0.98],
      tshadow: [0, 0, 0, 0],
    },
    forest: {
      text: [10, 40, 26, 1],
      text2: [84, 110, 96, 1],
      card: [255, 255, 255, 0.92],
      border: [22, 163, 74, 0.16],
      item: [246, 254, 249, 1],
      accent: [22, 163, 74, 1],
      accentText: [255, 255, 255, 1],
      btn: [21, 128, 61, 1],
      btnText: [255, 255, 255, 1],
      panel: [255, 255, 255, 0.98],
      tshadow: [0, 0, 0, 0],
    },
    rose: {
      text: [60, 14, 32, 1],
      text2: [128, 92, 104, 1],
      card: [255, 255, 255, 0.92],
      border: [219, 39, 119, 0.14],
      item: [255, 248, 250, 1],
      accent: [219, 39, 119, 1],
      accentText: [255, 255, 255, 1],
      btn: [219, 39, 119, 1],
      btnText: [255, 255, 255, 1],
      panel: [255, 255, 255, 0.98],
      tshadow: [0, 0, 0, 0],
    },
  };
  const PAL_VARS = {
    text: '--t-text',
    text2: '--t-text2',
    card: '--t-card',
    border: '--t-border',
    item: '--t-item',
    accent: '--t-accent',
    accentText: '--t-accent-text',
    btn: '--t-btn',
    btnText: '--t-btn-text',
    panel: '--t-panel',
    tshadow: '--t-tshadow',
  };

  const GOALS = [
    { text: 'Review pull requests', doneAt: -1 },
    { text: 'Write project status update', doneAt: T.check1, id: 'chk-1' },
    { text: '30-minute deep work block', doneAt: T.check2, id: 'chk-2' },
    { text: GOAL_TEXT, doneAt: Number.POSITIVE_INFINITY, addAt: T.addClick },
  ];

  const QUOTES = [
    {
      text: 'Focus on being productive instead of busy.',
      author: 'Tim Ferriss',
      cat: 'Productivity',
      color: '#10B981',
    },
    {
      text: 'Wherever you are, be all there.',
      author: 'Jim Elliot',
      cat: 'Mindfulness',
      color: '#06B6D4',
    },
    {
      text: "You can't use up creativity. The more you use, the more you have.",
      author: 'Maya Angelou',
      cat: 'Creativity',
      color: '#EC4899',
    },
  ];
  const QUOTE_SWITCHES = [T.refresh1, T.refresh2];

  const STATS = [
    {
      icon: 'Flame',
      value: 17,
      label: 'Current Streak',
      sub: 'Longest: 17 days',
      color: '#f97316',
      chip: '#ffedd5',
    },
    { icon: 'Target', value: 3, label: 'Goals Today', sub: 'This week: 12 | Month: 41' },
    {
      icon: 'Flag',
      value: 1,
      label: 'Active Goals',
      sub: '63% avg progress | 38 completed this month',
      color: '#9333ea',
      chip: '#f3e8ff',
    },
    { icon: 'Calendar', value: 4, label: 'Pomodoros Today', sub: 'Focus sessions completed' },
    { icon: 'TrendingUp', value: 217, label: 'Quotes Viewed', sub: 'This week: 19' },
    {
      icon: 'Clock',
      value: 100,
      label: 'Focus Time Today',
      sub: 'This week: 12h 55m',
      format: 'hm',
    },
  ];
  const CATS = [
    ['Inspiration', 17, '#8B5CF6'],
    ['Learning', 22, '#3B82F6'],
    ['Productivity', 30, '#10B981'],
    ['Mindfulness', 23, '#06B6D4'],
    ['Success', 18, '#F59E0B'],
    ['Creativity', 23, '#EC4899'],
    ['Resilience', 22, '#EF4444'],
    ['Leadership', 21, '#6366F1'],
  ];
  const DONUTS = [
    ['72%', 0.72, 'Overall', '18 of 25 goals'],
    ['83%', 0.83, 'This Week', '10 of 12 goals'],
    ['76%', 0.76, 'This Month', '31 of 41 goals'],
  ];
  const HOURS = [0, 0, 0, 0, 0, 0, 0, 1, 3, 11, 20, 8, 4, 6, 14, 15, 12, 5, 2, 1, 0, 0, 0, 0];
  const PEAK_HOURS = [10, 15, 14];
  const WEEKDAYS = [4, 13, 18, 12, 14, 15, 4];

  const CAPTIONS = [
    {
      start: 11.3,
      end: 14.0,
      icon: 'Monitor',
      color: ['#8b5cf6', '#6d28d9'],
      kicker: 'Meet Cuewise',
      title: 'A calm new tab.',
      body: 'Your focus for the day and a quote worth reading, every time you open a tab.',
    },
    {
      start: 14.0,
      end: 20.4,
      icon: 'Target',
      color: ['#10b981', '#059669'],
      kicker: "Today's Focus",
      title: 'Set your intention.',
      body: 'Add what matters and check it off as you go. Unfinished goals carry over in one click.',
    },
    {
      start: 20.4,
      end: 26.4,
      icon: 'BookMarked',
      color: ['#8b5cf6', '#6d28d9'],
      kicker: 'Daily wisdom',
      title: 'Quotes that land.',
      body: '100 hand-picked quotes across 10 categories. Favorite the ones that stick, or add your own.',
    },
    {
      start: 26.4,
      end: 34.5,
      icon: 'Timer',
      color: ['#f59e0b', '#d97706'],
      kicker: 'Deep work',
      title: 'Pomodoro Timer',
      body: 'Pick a goal, put on some rain or a playlist, and start a 25-minute session.',
    },
    {
      start: 34.5,
      end: 40.0,
      icon: 'Maximize2',
      color: ['#6366f1', '#4338ca'],
      kicker: 'Zero distractions',
      title: 'Focus Mode',
      body: 'A full-screen timer and the one goal you picked. Everything else fades away.',
    },
    {
      start: 40.2,
      end: 48.0,
      icon: 'BarChart3',
      color: ['#3b82f6', '#2563eb'],
      kicker: 'See your progress',
      title: 'Insights',
      body: 'Streaks, focus time and your most productive hours. Gentle stats that celebrate progress.',
    },
    {
      start: 48.2,
      end: 52.6,
      icon: 'Bell',
      color: ['#f59e0b', '#d97706'],
      kicker: 'Reminders',
      title: 'Nudges, right on time.',
      body: 'A notification when it’s due, with Done or Snooze right there. Or answer it from the bell.',
    },
    {
      start: 52.7,
      end: 57.6,
      icon: 'Brain',
      color: ['#06b6d4', '#0891b2'],
      kicker: 'Learn as you go',
      title: 'Concept Cards',
      body: 'Save what you’re learning. Bring it to mind, reveal, and it comes back right when it’s due.',
    },
    {
      start: 57.8,
      end: 66.3,
      icon: 'Sun',
      color: ['#ec4899', '#db2777'],
      kicker: 'Make it yours',
      title: 'Four themes.',
      body: 'Purple, Forest, Rose or Glass, in light or dark, with three densities.',
    },
  ];

  const buildRidge = (r, base, amp, freq) => {
    const ph = [r() * 6.28, r() * 6.28, r() * 6.28];
    let d = `M0 ${H}`;
    for (let x = 0; x <= W; x += 12) {
      const y =
        base -
        amp *
          (0.55 * Math.sin(x * freq + ph[0]) +
            0.3 * Math.sin(x * freq * 2.3 + ph[1]) +
            0.3 * Math.abs(Math.sin(x * freq * 4.7 + ph[2])));
      d += ` L${x} ${y.toFixed(1)}`;
    }
    return `${d} L${W} ${H} Z`;
  };

  const buildDusk = () => {
    const r = rng(7);
    const layers = [
      [440, 120, 0.0042, '#9b7cc0'],
      [520, 100, 0.0058, '#71539a'],
      [600, 80, 0.0081, '#4a3570'],
      [680, 64, 0.011, '#2d2049'],
      [760, 44, 0.0155, '#170f29'],
    ];
    const ridges = layers
      .map(([base, amp, freq, fill], i) => {
        const haze = `<rect x="0" y="${base - 40}" width="${W}" height="140" fill="url(#haze)" opacity="${0.5 - i * 0.08}"/>`;
        return `<path d="${buildRidge(r, base, amp, freq)}" fill="${fill}"/>${i < 3 ? haze : ''}`;
      })
      .join('');
    return `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
            <defs>
              <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#2a1d55"/><stop offset="0.42" stop-color="#6f4a99"/>
                <stop offset="0.68" stop-color="#d58f93"/><stop offset="0.86" stop-color="#f7c59b"/>
              </linearGradient>
              <radialGradient id="glow" cx="0.66" cy="0.56" r="0.42">
                <stop offset="0" stop-color="#ffe6bf" stop-opacity="0.85"/><stop offset="1" stop-color="#ffe6bf" stop-opacity="0"/>
              </radialGradient>
              <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#f3c7c0" stop-opacity="0"/><stop offset="0.5" stop-color="#f3c7c0" stop-opacity="0.35"/><stop offset="1" stop-color="#f3c7c0" stop-opacity="0"/>
              </linearGradient>
            </defs>
            <rect width="${W}" height="${H}" fill="url(#sky)"/>
            <rect width="${W}" height="${H}" fill="url(#glow)"/>
            <circle cx="950" cy="430" r="46" fill="#fff0d6"/>
            ${ridges}
          </svg>`;
  };

  const buildNight = () => {
    const r = rng(21);
    let stars = '';
    for (let i = 0; i < 240; i++) {
      const x = (r() * W).toFixed(1);
      const y = (r() * 560).toFixed(1);
      const s = (0.5 + r() * 1.4).toFixed(2);
      stars += `<circle class="star" cx="${x}" cy="${y}" r="${s}" fill="#fff" opacity="${(0.35 + r() * 0.6).toFixed(2)}"/>`;
    }
    const ridges = [
      [560, 150, 0.0036, '#1b1b3d'],
      [650, 90, 0.0062, '#121330'],
      [740, 60, 0.011, '#090a1c'],
    ]
      .map(
        ([base, amp, freq, fill]) => `<path d="${buildRidge(r, base, amp, freq)}" fill="${fill}"/>`
      )
      .join('');
    return `<svg aria-hidden="true" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
            <defs>
              <linearGradient id="nsky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#050818"/><stop offset="0.55" stop-color="#18163c"/><stop offset="0.8" stop-color="#3a2a62"/>
              </linearGradient>
              <filter id="soft"><feGaussianBlur stdDeviation="40"/></filter>
            </defs>
            <rect width="${W}" height="${H}" fill="url(#nsky)"/>
            <ellipse cx="760" cy="260" rx="620" ry="90" fill="#a78bfa" opacity="0.22" filter="url(#soft)" transform="rotate(-24 760 260)"/>
            <ellipse cx="620" cy="320" rx="300" ry="60" fill="#f0abfc" opacity="0.14" filter="url(#soft)" transform="rotate(-24 620 320)"/>
            ${stars}
            ${ridges}
          </svg>`;
  };

  const build = () => {
    $('bg-glass').innerHTML = buildDusk();
    $('bg-night').innerHTML = buildNight();
    $('mini-focus').innerHTML =
      '<div style="position:relative;width:32px;height:32px;border-radius:8px;display:grid;place-items:center;background:rgba(0,0,0,.4);box-shadow:0 0 0 2px #fff">' +
      iconSvg('CloudRain', 16, 2) +
      '<span style="position:absolute;left:-3px;top:-3px;width:9px;height:9px;border-radius:50%;background:#fff"></span></div>';

    const tabstrip = $('tabstrip');
    for (let i = 0; i < 9; i++) {
      const tab = document.createElement('div');
      tab.className = i === 6 ? 'tab-ghost cue' : 'tab-ghost';
      tab.dataset.fx = 'drop';
      tab.dataset.at = (0.1 + i * 0.12).toFixed(2);
      tab.innerHTML = '<i></i><b></b>';
      tabstrip.appendChild(tab);
    }

    $('frows').innerHTML = GOALS.map(
      (g, i) => `<div class="frow-wrap" id="grow-${i}"><div class="frow">
              <div class="chk" ${g.id ? `id="${g.id}"` : ''}><span class="fill"></span>
                <svg viewBox="0 0 24 24" fill="none" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="M20 6 9 17l-5-5"/></svg></div>
              <span class="ftext">${g.text}<span class="strike"></span></span></div></div>`
    ).join('');

    const heart = $('q-heart');
    for (let i = 0; i < 8; i++) {
      const dot = document.createElement('span');
      dot.className = 'burst';
      heart.appendChild(dot);
    }

    $('stats').innerHTML = STATS.map(
      (
        s
      ) => `<div class="stat glass"><div class="top"><div class="sic" style="${s.chip ? `background:${s.chip};color:${s.color}` : ''}"><i class="ic" data-i="${s.icon}" data-s="22"></i></div>
              <b style="${s.color ? `color:${s.color}` : ''}">0</b></div><div class="lbl">${s.label}</div><div class="sub">${s.sub}</div></div>`
    ).join('');

    $('cats').innerHTML = CATS.map(
      ([name, v, color]) =>
        `<div class="cat"><span class="nm">${name}</span><div class="trk"><i style="background:${color}" data-v="${v}"></i><b>${v}</b></div></div>`
    ).join('');

    $('donuts').innerHTML = DONUTS.map(
      ([
        label,
        ,
        title,
        sub,
      ]) => `<div class="donut"><svg viewBox="0 0 180 180" width="170" height="170" fill="none">
              <circle cx="90" cy="90" r="74" stroke="rgba(255,255,255,0.12)" stroke-width="20"/>
              <circle class="arc" cx="90" cy="90" r="74" stroke="rgba(255,255,255,0.88)" stroke-width="20" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/></svg>
              <b>${label}</b><span>${title}<br/>${sub}</span></div>`
    ).join('');

    const maxH = Math.max(...HOURS);
    $('hbars-hour').innerHTML = HOURS.map((v, h) => {
      const peak = PEAK_HOURS.includes(h);
      const shade = 0.22 + (0.66 * v) / maxH;
      return `<i data-v="${v / maxH}" style="background:rgba(255,255,255,${shade.toFixed(2)});${peak ? 'box-shadow:inset 0 0 0 2px #f59e0b' : ''}"></i>`;
    }).join('');
    const maxD = Math.max(...WEEKDAYS);
    $('hbars-day').innerHTML = WEEKDAYS.map((v) => {
      const shade = 0.2 + (0.66 * v) / maxD;
      return `<i data-v="${v / maxD}" style="background:rgba(255,255,255,${shade.toFixed(2)})"></i>`;
    }).join('');

    $('captions').innerHTML = CAPTIONS.map(
      (c, i) => `<div class="cap" id="cap-${i}">
              <div class="kicker" data-fx="up" data-at="0.1"><div class="icon-chip" style="background:linear-gradient(135deg,${c.color[0]},${c.color[1]})"><i class="ic" data-i="${c.icon}" data-s="30"></i></div>${c.kicker}</div>
              <div class="title" data-fx="up" data-at="0.25">${c.title}</div>
              <div class="body" data-fx="up" data-at="0.45">${c.body}</div></div>`
    ).join('');

    for (const line of document.querySelectorAll('[data-words]')) {
      const start = Number(line.dataset.words);
      let index = 0;
      const makeWord = (w, cls) => {
        const span = document.createElement('span');
        span.className = cls ? `word ${cls}` : 'word';
        span.textContent = w;
        span.dataset.fx = 'word';
        span.dataset.at = (start + index * 0.11).toFixed(2);
        span.dataset.dur = '0.7';
        index++;
        return span;
      };
      for (const child of [...line.childNodes]) {
        const cls = child.nodeType === Node.ELEMENT_NODE ? child.className : '';
        for (const w of child.textContent.split(/\s+/).filter(Boolean)) {
          line.insertBefore(makeWord(w, cls), child);
        }
        child.remove();
      }
    }

    hydrateIcons(document);
  };

  build();

  const el = {
    app: $('app'),
    browser: $('browser'),
    chrome: $('chrome'),
    viewport: $('viewport'),
    cursor: $('cursor'),
    ripple: $('ripple'),
    stage: $('stage'),
  };
  const scenes = [...document.querySelectorAll('.scene')].map((s) => ({
    el: s,
    start: Number(s.dataset.start),
    end: Number(s.dataset.end),
    fx: [...s.querySelectorAll('[data-fx]')].filter((f) => !f.closest('.cap')),
    rings: [...s.querySelectorAll('.ring')],
    dots: [...s.querySelectorAll('.cue-dot')],
  }));
  const duration = Math.max(...scenes.map((s) => s.end));
  const caps = CAPTIONS.map((c, i) => ({
    ...c,
    el: $(`cap-${i}`),
    fx: [...$(`cap-${i}`).querySelectorAll('[data-fx]')],
  }));
  const pages = ['p-home', 'p-pomo', 'p-focus', 'p-insights'].map((id) => $(id));
  const stars = [...document.querySelectorAll('#bg-night .star')].slice(0, 60);
  const statEls = [...document.querySelectorAll('#stats .stat')];
  const catEls = [...document.querySelectorAll('#cats .trk i')];
  const donutEls = [...document.querySelectorAll('#donuts .arc')];
  const hourEls = [...document.querySelectorAll('#hbars-hour i')];
  const dayEls = [...document.querySelectorAll('#hbars-day i')];
  const burstEls = [...document.querySelectorAll('#q-heart .burst')];
  const view = { vx: 0, vy: 0, k: 1, z: 1, tx: 0, ty: 0 };

  const applyFx = (node, lt) => {
    const at = Number(node.dataset.at || 0);
    const dur = Number(node.dataset.dur || 0.8);
    const p = clamp01((lt - at) / dur);
    const e = outCubic(p);
    let transform = '';
    let filter = '';
    switch (node.dataset.fx) {
      case 'up':
        transform = `translateY(${(1 - e) * 28}px)`;
        break;
      case 'left':
        transform = `translateX(${(1 - e) * -40}px)`;
        break;
      case 'drop':
        transform = `translateY(${(1 - e) * -30}px)`;
        break;
      case 'pop':
        transform = `scale(${lerp(0.7, 1, outBack(p))})`;
        break;
      case 'scale':
        transform = `scale(${lerp(0.8, 1, outBack(p))})`;
        break;
      case 'word':
        transform = `translateY(${(1 - e) * 22}px)`;
        filter = `blur(${(1 - e) * 10}px)`;
        break;
    }
    node.style.opacity = String(e);
    node.style.transform = transform;
    node.style.filter = filter;
  };

  const appRect = (node) => {
    let x = 0;
    let y = 0;
    let n = node;
    while (n && n !== el.app) {
      x += n.offsetLeft;
      y += n.offsetTop;
      n = n.offsetParent;
    }
    return { x: x + node.offsetWidth / 2, y: y + node.offsetHeight / 2 };
  };

  const appToStage = ([x, y]) => [
    view.vx + view.k * (view.tx + view.z * x),
    view.vy + view.k * (view.ty + view.z * y),
  ];

  const resolveTarget = (target) => {
    if (typeof target === 'string') {
      const r = $(target).getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    }
    if (target.s) {
      return target.s;
    }
    return appToStage(target.a);
  };

  const transition = (t, events, dur) => {
    let i = 0;
    while (i + 1 < events.length && t >= events[i + 1][0]) {
      i++;
    }
    const cur = events[i][1];
    const prev = i > 0 ? events[i - 1][1] : cur;
    const p = i > 0 ? inOutCubic(clamp01((t - events[i][0]) / dur)) : 1;
    return { cur, prev, p };
  };

  const weightOf = (name, cur, prev, p) => {
    if (prev === cur) {
      return name === cur ? 1 : 0;
    }
    let w = 0;
    if (name === cur) {
      w += p;
    }
    if (name === prev) {
      w += 1 - p;
    }
    return w;
  };

  const rgba = (c) =>
    `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${c[3].toFixed(3)})`;

  const setIn = (node, p, dy = 16) => {
    node.style.opacity = String(p);
    node.style.transform = `translateY(${(1 - p) * dy}px)`;
  };

  const applyTheme = (t) => {
    const { cur, prev, p } = transition(t, THEMES, 0.45);
    for (const [key, cssVar] of Object.entries(PAL_VARS)) {
      const a = PALETTES[prev][key];
      const b = PALETTES[cur][key];
      el.app.style.setProperty(cssVar, rgba(a.map((v, j) => lerp(v, b[j], p))));
    }
    for (const name of ['glass', 'purple', 'forest', 'rose']) {
      const w = weightOf(name, cur, prev, p);
      $(`bg-${name}`).style.opacity = String(w);
      $(`sw-${name}`).querySelector('.ringsel').style.opacity = String(w);
    }
    const glassW = weightOf('glass', cur, prev, p);
    $('tp-glass').style.maxHeight = `${glassW * 120}px`;
    $('tp-glass').style.opacity = String(glassW);
  };

  const applyBrowser = (t) => {
    const full = kf(t, [
      [T.expandClick + 0.05, 0],
      [T.expandClick + 1.0, 1],
      [T.focusOut, 1],
      [T.focusOut + 0.9, 0],
    ]);
    const w = lerp(1250, 1920, full);
    const barH = lerp(80, 0, full);
    const vh = (w * H) / W;
    const x = lerp(590, 0, full);
    const y = (1080 - barH - vh) / 2;
    const enter = ramp(t, T.appStart, 1.1);
    const exit = ramp(t, T.appEnd - 1.0, 0.9, inCubic);
    const b = el.browser.style;
    b.left = `${x}px`;
    b.top = `${y}px`;
    b.width = `${w}px`;
    b.height = `${barH + vh}px`;
    b.borderRadius = `${lerp(16, 0, full)}px`;
    b.opacity = String(Math.min(enter, 1 - exit));
    b.transform = `translateY(${(1 - enter) * 90 + exit * 40}px) scale(${lerp(0.94, 1, enter) * lerp(1, 0.95, exit)})`;
    el.chrome.style.height = `${barH}px`;
    el.viewport.style.height = `${vh}px`;

    const newTab = ramp(t, T.newTab, 0.35);
    const tab = $('tab-new');
    tab.style.width = `${lerp(0, 200, newTab)}px`;
    tab.style.padding = `0 ${lerp(0, 12, newTab)}px`;
    const isNew = t >= T.newTab + 0.05;
    tab.classList.toggle('active', isNew);
    $('tab-doc').classList.toggle('active', !isNew);
    $('omni-text').textContent = isNew ? 'Search or type a URL' : 'docs.example.com/q3-planning';
    $('omni-text').style.color = isNew ? 'rgba(255,255,255,0.45)' : '';
    setIcon($('omni-icon'), isNew ? 'Search' : 'Lock', 13);

    view.vx = x;
    view.vy = y + barH;
    view.k = w / W;
  };

  const applyCamera = (t) => {
    const keys = CAMERA.map(([time, z, target]) => {
      let f;
      if (target === 'center') {
        f = { x: W / 2, y: H / 2 };
      } else if (Array.isArray(target)) {
        f = { x: target[0], y: target[1] };
      } else {
        f = appRect($(target));
      }
      return [time, [z, f.x, f.y]];
    });
    const [z, fx, fy] = kf(t, keys);
    view.z = z;
    view.tx = Math.min(0, Math.max(W - W * z, W / 2 - z * fx));
    view.ty = Math.min(0, Math.max(H - H * z, H / 2 - z * fy));
    el.app.style.transform = `scale(${view.k}) translate(${view.tx}px, ${view.ty}px) scale(${z})`;
  };

  const applyPages = (t) => {
    const { cur, prev, p } = transition(t, PAGES, 0.6);
    for (const page of pages) {
      const w = weightOf(page.id, cur, prev, p);
      page.style.opacity = String(w);
      page.style.visibility = w > 0.001 ? 'visible' : 'hidden';
      page.style.transform = page.id === cur && p < 1 ? `translateY(${(1 - p) * 18}px)` : '';
    }
  };

  const applyGoals = (t) => {
    const added = ramp(t, T.addClick + 0.05, 0.4);
    const total = 3 + (t >= T.addClick + 0.05 ? 1 : 0);
    let done = 0;
    GOALS.forEach((g, i) => {
      const wrap = $(`grow-${i}`);
      if (g.addAt !== undefined) {
        wrap.style.maxHeight = `${lerp(0, 52, added)}px`;
        wrap.style.opacity = String(added);
      }
      const always = g.doneAt < 0;
      if (t >= g.doneAt) {
        done++;
      }
      const pop = always ? 1 : outBack(clamp01((t - g.doneAt) / 0.35));
      wrap.querySelector('.fill').style.transform = `scale(${Math.max(0, pop)})`;
      wrap.querySelector('.chk').style.borderColor = pop > 0.5 ? 'transparent' : '';
      wrap.querySelector('.chk path').style.strokeDashoffset = String(
        1 - (always ? 1 : ramp(t, g.doneAt + 0.1, 0.3))
      );
      wrap.querySelector('.strike').style.width =
        `${(always ? 1 : ramp(t, g.doneAt + 0.1, 0.35)) * 100}%`;
      wrap.querySelector('.ftext').style.opacity = String(
        lerp(1, 0.5, always ? 1 : ramp(t, g.doneAt, 0.35))
      );
    });
    const frac = kf(t, [
      [T.addClick, 1 / 3],
      [T.addClick + 0.4, 1 / 4],
      [T.check1, 1 / 4],
      [T.check1 + 0.5, 2 / 4],
      [T.check2, 2 / 4],
      [T.check2 + 0.5, 3 / 4],
    ]);
    $('fring').style.strokeDashoffset = String(1 - frac);
    $('fring-label').textContent = `${done}/${total}`;
    $('fsub').textContent = `${total - done} to go — keep your momentum`;

    const focused = t >= T.inputClick && t < T.addClick + 0.5;
    const typed =
      t < T.typeStart
        ? 0
        : Math.min(GOAL_TEXT.length, Math.floor((t - T.typeStart) / T.keyGap) + 1);
    const text = t >= T.addClick + 0.05 ? '' : GOAL_TEXT.slice(0, typed);
    $('goal-text').textContent = text;
    $('goal-ph').style.display = text ? 'none' : '';
    const typing = t >= T.typeStart && t < T.typeStart + GOAL_TEXT.length * T.keyGap + 0.3;
    const caretOn = focused && (typing || Math.floor(t * 2.2) % 2 === 0);
    $('goal-caret').style.opacity = caretOn ? '1' : '0';
    $('goal-input').style.boxShadow = focused ? '0 0 0 2px rgba(255,255,255,0.35)' : '';
    $('goal-add').style.transform = `scale(${1 - 0.08 * bump(t, T.addClick - 0.05, 0.2)})`;
  };

  const applyQuote = (t, conceptMode, qIn) => {
    let qi = 0;
    let qo = 1;
    for (const s of QUOTE_SWITCHES) {
      if (t >= s + 0.22) {
        qi++;
      }
      if (t >= s && t < s + 0.22) {
        qo = 1 - (t - s) / 0.22;
      } else if (t >= s + 0.22 && t < s + 0.6) {
        qo = outCubic((t - s - 0.22) / 0.38);
      }
    }
    const q = QUOTES[qi];
    $('qtext').textContent = q.text;
    $('qauthor').textContent = `— ${q.author}`;
    $('qbadge').textContent = q.cat;
    $('qbadge').style.background = q.color;
    const qb = $('qbody');
    qb.style.opacity = String(qo);
    qb.style.transform = `translateY(${(1 - qo) * 8}px)`;
    qb.style.filter = qo < 1 ? `blur(${(1 - qo) * 6}px)` : '';
    $('quote').style.opacity = String(qIn * (1 - conceptMode));
    $('quote').style.transform = `translateY(${(1 - qIn) * 16}px)`;
    const spin = QUOTE_SWITCHES.reduce((a, s) => a + 360 * outCubic(clamp01((t - s) / 0.6)), 0);
    $('q-refresh-ic').style.transform = `rotate(${spin}deg)`;

    const heart = $('q-heart');
    heart.classList.toggle('fav', t >= T.heart && t < T.refresh2 + 0.22);
    heart.style.transform = `scale(${1 + 0.3 * bump(t, T.heart, 0.35)})`;
    const bp = clamp01((t - T.heart) / 0.6);
    burstEls.forEach((dot, i) => {
      const a = (i / burstEls.length) * Math.PI * 2;
      const r = lerp(10, 34, outCubic(bp));
      dot.style.transform = `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px) scale(${1 - bp * 0.6})`;
      dot.style.opacity = t >= T.heart && bp < 1 ? String(1 - bp) : '0';
    });
  };

  const applyConcept = (t, conceptMode, reveal) => {
    const concept = $('concept');
    concept.style.opacity = String(conceptMode);
    concept.style.transform = `translateY(${(1 - conceptMode) * 20}px)`;
    concept.style.visibility = conceptMode > 0.001 ? 'visible' : 'hidden';
    $('chint').style.maxHeight = `${lerp(24, 0, reveal)}px`;
    $('chint').style.opacity = String(1 - reveal);
    $('ccard').style.maxHeight = `${lerp(0, 214, reveal)}px`;
    $('ccard').style.marginTop = `${lerp(0, 20, reveal)}px`;
    setIcon($('c-reveal-ic'), t >= T.revealClick ? 'SkipForward' : 'Eye', 19);
    $('c-reveal').style.transform = `scale(${1 - 0.1 * bump(t, T.revealClick - 0.05, 0.2)})`;
    $('cc-good').style.background = t >= T.goodClick ? 'rgba(52, 211, 153, 0.3)' : '';
  };

  const applyReminders = (t) => {
    const fired = t >= T.remFire;
    const answered = t >= T.notifDone;
    const needs = fired && !answered;
    const bell = $('bell');
    bell.style.borderColor = needs ? 'rgba(248,113,113,0.8)' : '';
    bell.style.color = needs ? '#f87171' : '';
    bell.style.boxShadow = needs
      ? `0 0 ${12 + 10 * Math.abs(Math.sin(t * 3))}px rgba(248,113,113,0.45)`
      : '';
    $('bell-dot').textContent = answered ? '1' : '2';

    const open = window01(t, T.bellClick, T.panelClose, 0.3);
    const panel = $('rpanel');
    panel.style.opacity = String(open);
    panel.style.transform = `translateY(${(1 - open) * 12}px) scale(${lerp(0.96, 1, open)})`;
    panel.style.visibility = open > 0.001 ? 'visible' : 'hidden';
    const gone = ramp(t, T.notifDone + 0.15, 0.4, inOutCubic);
    $('rp-hero-wrap').style.maxHeight = `${lerp(170, 0, gone)}px`;
    $('rp-hero-wrap').style.opacity = String(1 - gone);
    $('rp-count').textContent = answered ? '1' : '2';
    $('rp-sec-count').textContent = answered ? '1' : '2';
    $('rp-sub').style.opacity = String(1 - gone);

    const n = ramp(t, T.remFire, 0.5, outBack) * (1 - ramp(t, T.notifDone + 0.1, 0.35, inCubic));
    const notif = $('notif');
    notif.style.opacity = String(clamp01(n));
    notif.style.transform = `translateX(${(1 - clamp01(n)) * 60}px)`;
    $('notif-done').style.background = t >= T.notifDone ? 'rgba(255,255,255,0.3)' : '';
  };

  const applyHome = (t) => {
    const intro = (d) => ramp(t, T.homeIn + d, 0.7);
    setIn($('home-tl'), intro(0.4), -10);
    setIn($('home-tr'), intro(0.4), -10);
    setIn($('bell'), intro(0.6), 10);

    const conceptMode = ramp(t, T.conceptIn, 0.5, inOutCubic) * (1 - ramp(t, T.conceptOut, 0.4));
    const reveal =
      ramp(t, T.revealClick + 0.05, 0.5, inOutCubic) * (1 - ramp(t, T.conceptOut, 0.4));
    const fIn = intro(0.1);
    $('fcard').style.opacity = String(fIn);
    $('fcard').style.transform = `translateY(${(1 - fIn) * 22 - reveal * 122}px)`;

    applyGoals(t);
    applyQuote(t, conceptMode, intro(0.3));
    applyConcept(t, conceptMode, reveal);
    applyReminders(t);

    const menu = window01(t, T.gearClick, T.themeClick, 0.2);
    $('menu').style.opacity = String(menu);
    $('menu').style.transform = `scale(${lerp(0.96, 1, menu)})`;
    $('menu').style.visibility = menu > 0.001 ? 'visible' : 'hidden';

    const dock = window01(t, T.themeClick + 0.05, T.tpClose + 0.05, 0.5);
    const d = inOutCubic(dock);
    $('p-home').style.setProperty('--dock', `${d * 320}px`);
    $('tpanel').style.transform = `translateX(${(1 - d) * 100}%)`;
  };

  const applyPomodoro = (t) => {
    const picked = t >= T.goalPick;
    $('ptitle').textContent = picked ? GOAL_TEXT : 'Focus Session';
    $('phint').style.maxHeight = picked ? '0px' : '16px';
    const drop = window01(t, T.goalOpen, T.goalPick + 0.05, 0.18);
    $('gdrop').style.opacity = String(drop);
    $('gdrop').style.visibility = drop > 0.001 ? 'visible' : 'hidden';
    $('gpick').style.opacity = t >= T.goalPick - 0.2 ? '1' : '0.85';
    setIcon($('pchev'), drop > 0.5 ? 'ChevronUp' : 'ChevronDown', 16);

    const snd = window01(t, T.tileClick, T.sndClose, 0.22);
    $('snd').style.opacity = String(snd);
    $('snd').style.transform = `scale(${lerp(0.96, 1, snd)})`;
    $('snd').style.visibility = snd > 0.001 ? 'visible' : 'hidden';
    const onSounds = ramp(t, T.soundsTab, 0.25);
    $('pane-yt').style.opacity = String(1 - onSounds);
    $('pane-sounds').style.opacity = String(onSounds);
    $('tab-yt').classList.toggle('on', t < T.soundsTab);
    $('tab-sounds').classList.toggle('on', t >= T.soundsTab);
    const rain = t >= T.rainClick;
    const rt = $('tile-rain');
    rt.style.borderColor = rain ? '#fff' : '';
    rt.style.background = rain ? 'rgba(255,255,255,0.1)' : '';
    rt.querySelector('small').style.opacity = rain ? '1' : '0';
    setIcon($('mini-ic'), rain ? 'CloudRain' : 'Music', 16);
    $('mini-tile').style.boxShadow = rain ? '0 0 0 2px #fff, 0 4px 10px rgba(0,0,0,0.3)' : '';
    $('mini-dot').style.opacity = rain ? String(0.6 + 0.4 * Math.abs(Math.sin(t * 3))) : '0';
    $('mini-pause').style.opacity = rain ? '1' : '0';

    const running = t >= T.startClick;
    const elapsed = running ? (t - T.startClick) * TIMER_RATE : 0;
    $('ptime').textContent = mmss(1500 - elapsed);
    $('ftime').textContent = mmss(1500 - elapsed);
    $('pring-prog').style.strokeDashoffset = String(1 - elapsed / 1500);
    $('pdash-fill').style.width = `${(elapsed / 1500) * 100}%`;
    const start = $('pomo-start');
    start.style.background = running ? '#d97706' : '';
    start.style.transform = `scale(${1 - 0.08 * bump(t, T.startClick - 0.05, 0.2)})`;
    $('pstart-label').textContent = running ? 'Pause' : 'Start';
    setIcon($('pstart-ic'), running ? 'Pause' : 'Play', 16);
    $('p-reset').style.display = running ? '' : 'none';
    $('p-popout').style.display = running ? '' : 'none';
    const soundLine = running && rain ? ramp(t, T.startClick, 0.4) : 0;
    $('psound').style.maxHeight = `${soundLine * 20}px`;
    $('psound').style.marginTop = `${soundLine * 10}px`;
    $('psound').style.opacity = String(soundLine);

    const esc = bump(t, T.escPress, 0.3);
    $('esc-key').style.background = `rgba(255,255,255,${0.14 + esc * 0.5})`;
    $('esc-key').style.transform = `scale(${1 - esc * 0.1})`;
    stars.forEach((s, i) => {
      s.style.opacity = String(0.4 + 0.5 * Math.abs(Math.sin(t * (0.8 + (i % 5) * 0.3) + i)));
    });
  };

  const applyInsights = (t) => {
    const base = T.insightsNav + 0.4;
    statEls.forEach((card, i) => {
      setIn(card, ramp(t, base + i * 0.07, 0.6), 16);
      const s = STATS[i];
      const v = Math.round(lerp(0, s.value, ramp(t, base + 0.2 + i * 0.1, 1.3)));
      card.querySelector('b').textContent =
        s.format === 'hm' ? `${Math.floor(v / 60)}h ${v % 60}m` : String(v);
    });
    catEls.forEach((bar, i) => {
      const p = ramp(t, base + 0.8 + i * 0.07, 0.8);
      bar.style.width = `${p * (Number(bar.dataset.v) / 30) * 100}%`;
    });

    const adv = ramp(t, T.advClick + 0.05, 0.3);
    $('itab-over').classList.toggle('on', t < T.advClick);
    $('itab-adv').classList.toggle('on', t >= T.advClick);
    $('pane-over').style.opacity = String(1 - adv);
    $('pane-adv').style.opacity = String(adv);
    $('pane-over').style.visibility = adv < 0.999 ? 'visible' : 'hidden';
    $('pane-adv').style.visibility = adv > 0.001 ? 'visible' : 'hidden';
    donutEls.forEach((arc, i) => {
      arc.style.strokeDashoffset = String(
        1 - DONUTS[i][1] * ramp(t, T.advClick + 0.2 + i * 0.1, 0.9)
      );
    });
    const heat = $('pane-adv').children[1];
    const scroll = ramp(t, T.advClick + 1.1, 1.0, inOutCubic) * (heat.offsetTop - 4);
    $('pane-adv').style.transform = `translateY(${-scroll}px)`;
    hourEls.forEach((bar, i) => {
      const p = ramp(t, T.advClick + 1.9 + i * 0.03, 0.6, outBack);
      bar.style.height = `${Math.max(0, p) * Number(bar.dataset.v) * 100}%`;
    });
    dayEls.forEach((bar, i) => {
      const p = ramp(t, T.advClick + 2.2 + i * 0.06, 0.6, outBack);
      bar.style.height = `${Math.max(0, p) * Number(bar.dataset.v) * 100}%`;
    });
  };

  const applyCaptions = (t) => {
    for (const c of caps) {
      if (t < c.start || t > c.end) {
        c.el.style.visibility = 'hidden';
        continue;
      }
      const out = clamp01((t - (c.end - 0.35)) / 0.35);
      c.el.style.visibility = 'visible';
      c.el.style.opacity = String(1 - out);
      c.el.style.transform = `translateY(${-out * 16}px)`;
      for (const node of c.fx) {
        applyFx(node, t - c.start);
      }
    }
  };

  const applyCursor = (t) => {
    let i = -1;
    while (i + 1 < MOVES.length && t >= MOVES[i + 1][0]) {
      i++;
    }
    let pos;
    if (i < 0) {
      pos = resolveTarget(CURSOR_START);
    } else {
      const [t0, t1, target] = MOVES[i];
      const to = resolveTarget(target);
      if (t >= t1) {
        pos = to;
      } else {
        const from = resolveTarget(i > 0 ? MOVES[i - 1][2] : CURSOR_START);
        const p = inOutCubic(clamp01((t - t0) / (t1 - t0)));
        const dx = to[0] - from[0];
        const dy = to[1] - from[1];
        const arc = Math.sin(Math.PI * p) * 0.12;
        pos = [from[0] + dx * p - dy * arc, from[1] + dy * p + dx * arc];
      }
    }
    let press = 0;
    let ripple = null;
    for (const c of CLICKS) {
      press = Math.max(press, bump(t, c - 0.06, 0.18));
      if (t >= c && t < c + 0.5) {
        ripple = (t - c) / 0.5;
      }
    }
    const opacity = kf(t, CURSOR_OPACITY, (x) => x);
    el.cursor.style.opacity = String(opacity);
    el.cursor.style.transform = `translate(${pos[0] - 5}px, ${pos[1] - 3}px) scale(${1 - press * 0.16})`;
    if (ripple === null) {
      el.ripple.style.opacity = '0';
    } else {
      const r = lerp(6, 34, outCubic(ripple));
      el.ripple.style.opacity = String((1 - ripple) * 0.9 * opacity);
      el.ripple.style.width = `${r * 2}px`;
      el.ripple.style.height = `${r * 2}px`;
      el.ripple.style.transform = `translate(${pos[0] - r}px, ${pos[1] - r}px)`;
    }
  };

  const applyLogo = (scene, lt) => {
    const draw = inOutCubic(clamp01((lt - 0.15) / 1.1));
    for (const ring of scene.rings) {
      ring.style.strokeDashoffset = String(1 - draw);
    }
    const pop = clamp01((lt - 1.0) / 0.5);
    for (const dot of scene.dots) {
      dot.style.transformOrigin = '92px 60px';
      dot.style.transform = `scale(${pop === 0 ? 0 : outBack(pop)})`;
    }
  };

  const applyHookTabs = (scene, lt) => {
    const glow = clamp01((lt - 2.3) / 0.8);
    scene.el.querySelectorAll('.tab-ghost').forEach((tab, i) => {
      if (i === 6) {
        tab.style.transform = `${tab.style.transform} scale(${lerp(1, 1.12, outCubic(glow))})`;
      } else {
        tab.style.opacity = String(Number(tab.style.opacity) * lerp(1, 0.45, glow));
      }
    });
  };

  const applyHalos = (lt) => {
    ['halo-a', 'halo-b'].forEach((id, i) => {
      const phase = (((lt * 0.45 + i * 0.5) % 1) + 1) % 1;
      $(id).style.transform = `scale(${lerp(0.7, 1.35, phase)})`;
      $(id).style.opacity = String((1 - phase) * 0.9);
    });
  };

  const applyApp = (t) => {
    applyTheme(t);
    applyBrowser(t);
    applyPages(t);
    applyHome(t);
    applyPomodoro(t);
    applyInsights(t);
    applyCamera(t);
    const shown = ramp(t, T.newTab + 0.05, 0.5);
    $('docpage').style.opacity = String(1 - shown);
    el.app.style.opacity = String(shown);
    applyCaptions(t);
  };

  const seek = (t) => {
    $('backdrop').style.transform =
      `translate(${Math.sin(t * 0.07) * 40}px, ${Math.cos(t * 0.05) * 30}px) scale(${1.05 + Math.sin(t * 0.04) * 0.03})`;

    for (const scene of scenes) {
      if (t < scene.start || t > scene.end) {
        scene.el.style.visibility = 'hidden';
        continue;
      }
      const lt = t - scene.start;
      const span = scene.end - scene.start;
      const last = scene.end === duration;
      const fadeIn = scene.start === 0 ? 1 : outCubic(clamp01(lt / 0.7));
      const exitP = last ? 0 : clamp01((lt - (span - 0.5)) / 0.5);
      scene.el.style.visibility = 'visible';
      scene.el.style.opacity = String(Math.min(fadeIn, 1 - exitP));
      for (const node of scene.fx) {
        applyFx(node, lt);
      }
      if (scene.rings.length > 0) {
        applyLogo(scene, lt);
      }
      if (scene.el.id === 'hook') {
        applyHookTabs(scene, lt);
      }
      if (scene.el.id === 'privacy') {
        applyHalos(lt);
      }
      if (scene.el.id === 'app-scene') {
        applyApp(t);
      }
      if (scene.el.id === 'outro') {
        $('cta').style.transform = `scale(${1 - 0.06 * bump(t, T.ctaClick - 0.05, 0.25)})`;
        $('cta').style.filter = `brightness(${1 + 0.25 * bump(t, T.ctaClick - 0.05, 0.5)})`;
      }
      if (last) {
        el.stage.style.opacity = String(1 - clamp01((lt - (span - 1.2)) / 1.2));
      }
    }
    applyCursor(t);
  };

  const sfx = [
    ...CLICKS.map((t) => ({ t, kind: 'click' })),
    ...[...GOAL_TEXT].map((_, i) => ({ t: T.typeStart + i * T.keyGap, kind: 'key' })),
    { t: T.escPress, kind: 'key' },
    { t: T.heart, kind: 'pop' },
    { t: T.remFire, kind: 'pop' },
    { t: T.goodClick + 0.1, kind: 'pop' },
    ...[T.pomoClick, T.expandClick, T.focusOut, T.insightsNav, T.insBack, T.themeClick].map(
      (t) => ({
        t: t + 0.05,
        kind: 'whoosh',
      })
    ),
  ];

  const ready = (async () => {
    await document.fonts.ready;
    const fontsOk = (
      await Promise.all([
        document.fonts.load('700 40px Poppins'),
        document.fonts.load('400 20px Inter'),
      ])
    ).every((faces) => faces.length > 0);
    const bg = new Image();
    bg.src = 'bg-aurora.webp';
    await bg.decode();
    return { fontsOk };
  })();

  window.promo = { seek, duration, ready, sfx, scenes: scenes.map((s) => s.el.id) };

  const params = new URLSearchParams(location.search);
  // ?from=&to= loops one stretch, for the homepage hero; the page seeks it with postMessage.
  const from = Number(params.get('from') ?? 0);
  const to = Number(params.get('to') ?? duration);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const whenReady = (run) => {
    ready.then(run).catch((error) => console.error('Cuewise promo: could not start', error));
  };
  let t0 = performance.now();
  let now = from;
  let running = false;
  let paused = false;
  const report = () => {
    if (window.parent !== window) {
      window.parent.postMessage({ type: 'promo-time', t: now }, '/');
    }
  };
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin) {
      return;
    }
    // The page pauses the walkthrough while it is scrolled out of view.
    if (event.data?.type === 'promo-visible') {
      paused = !event.data.visible;
      if (!paused && running) {
        t0 = performance.now() - (now - from) * 1000;
      }
      // The page may have started listening after the first report, so answer with where we are.
      report();
      return;
    }
    if (event.data?.type !== 'promo-seek') {
      return;
    }
    const t = Number(event.data.t);
    t0 = performance.now() - (t - from) * 1000;
    if (still) {
      now = t + Number(event.data.still ?? 2);
      whenReady(() => {
        seek(now);
        report();
      });
    }
  });
  if (params.has('t')) {
    seek(Number(params.get('t')));
  } else if (still) {
    now = Number(params.get('still') ?? from);
    whenReady(() => {
      seek(now);
      report();
    });
  } else if (params.has('from') || !navigator.webdriver) {
    let lastReport = 0;
    const loop = () => {
      requestAnimationFrame(loop);
      if (paused) {
        return;
      }
      now = from + (((performance.now() - t0) / 1000) % (to - from));
      seek(now);
      if (performance.now() - lastReport > 200) {
        lastReport = performance.now();
        report();
      }
    };
    whenReady(() => {
      running = true;
      loop();
    });
  }
})();
