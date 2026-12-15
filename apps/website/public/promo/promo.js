(() => {
  const W = 1440;
  const H = 810;

  const ICONS = {
    BellRing: [
      'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9',
      'M10.3 21a1.94 1.94 0 0 0 3.4 0',
      'M22 8c0-2.3-.8-4.3-2-6',
      'M4 2C2.8 3.7 2 5.7 2 8',
    ],
    AlarmClock: [
      'c12,13,8',
      'M12 9v4l2 2',
      'M5 3 2 6',
      'm22 6-3-3',
      'M6.38 18.7 4 21',
      'M17.64 18.67 20 21',
    ],
    Flag: ['M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z', 'M4 22v-7'],
    Timer: ['M10 2h4', 'M12 14l3-3', 'c12,14,8'],
    Settings: [
      'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z',
      'c12,12,3',
    ],
    RefreshCw: [
      'M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8',
      'M21 3v5h-5',
      'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16',
      'M8 16H3v5',
    ],
    Heart: [
      'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z',
    ],
    EyeOff: [
      'M10.73 5.07a10.7 10.7 0 0 1 11.2 6.58 1 1 0 0 1 0 .7 10.7 10.7 0 0 1-1.44 2.49',
      'M14.08 14.16a3 3 0 0 1-4.24-4.24',
      'M17.48 17.5a10.75 10.75 0 0 1-15.42-5.15 1 1 0 0 1 0-.7 10.75 10.75 0 0 1 4.45-5.14',
      'm2 2 20 20',
    ],
    Filter: ['M22 3H2l8 9.46V19l4 2v-8.54z'],
    Plus: ['M5 12h14', 'M12 5v14'],
    Check: ['M20 6 9 17l-5-5'],
    Play: ['M6 3v18l14-9z'],
    Pause: ['r6,4,4,16,1', 'r14,4,4,16,1'],
    RotateCcw: ['M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5'],
    SkipForward: ['M6 4l10 8-10 8z', 'M20 4v16'],
    Minimize2: ['m14 10 7-7', 'M20 10h-6V4', 'm3 21 7-7', 'M4 14h6v6'],
    Music: ['M9 18V5l12-2v13', 'c6,18,3', 'c18,16,3'],
    Coffee: [
      'M10 2v2',
      'M14 2v2',
      'M6 2v2',
      'M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1',
    ],
    BarChart3: ['M3 3v16a2 2 0 0 0 2 2h16', 'M18 17V9', 'M13 17V5', 'M8 17v-3'],
    Clock: ['c12,12,10', 'M12 6v6l4 2'],
    Calendar: ['M8 2v4', 'M16 2v4', 'r3,4,18,18,2', 'M3 10h18'],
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
    Image: ['r3,3,18,18,2', 'c9,9,2', 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21'],
    Search: ['c11,11,8', 'm21 21-4.3-4.3'],
    Mail: ['r2,4,20,16,2', 'm22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7'],
    FileText: [
      'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z',
      'M14 2v4a2 2 0 0 0 2 2h4',
      'M16 13H8',
      'M16 17H8',
    ],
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
    Users: [
      'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
      'c9,7,4',
      'M22 21v-2a4 4 0 0 0-3-3.87',
      'M16 3.13a4 4 0 0 1 0 7.75',
    ],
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
    for (const node of root.querySelectorAll('i[data-i]')) {
      node.innerHTML = iconSvg(node.dataset.i, Number(node.dataset.s || 24), node.dataset.w || 2);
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
  const exporting = new URLSearchParams(location.search).has('render');
  const duration = 39;
  const scenes = [...document.querySelectorAll('.scene')].sort(
    (a, b) => Number(a.dataset.start) - Number(b.dataset.start)
  );
  const windows = [
    // Position, rotation, scale, tab and contents, back to front.
    [
      468,
      -112,
      6,
      0.85,
      'Search',
      'Search',
      '#2563eb',
      '<strong>Pricing examples</strong><p></p><p></p>',
    ],
    [908, 685, 9, 0.88, 'Mail', 'Drafts', '#f97316', '<strong>Following up</strong><p></p><p></p>'],
    [
      -75,
      380,
      7,
      0.85,
      'FileText',
      'Notes',
      '#8044dd',
      '<strong>Next steps</strong><p></p><p></p>',
    ],
    [
      1110,
      290,
      -8,
      0.94,
      'Users',
      'Team chat',
      '#da5097',
      '<strong>Messages</strong><b>9</b><ul><li>Any updates?</li><li>Can we talk?</li></ul>',
    ],
    [
      845,
      -63,
      10,
      0.98,
      'BarChart3',
      'Sales',
      '#109d78',
      '<strong>Q3 numbers</strong><div class="bars">' +
        [24, 40, 34, 68, 55, 43, 85, 69, 96].map((h) => `<i style="height:${h}%"></i>`).join('') +
        '</div>',
    ],
    [
      224,
      639,
      8,
      1,
      'Search',
      'Research',
      '#4284f5',
      '<strong>Competitor research</strong><p></p><p></p>',
    ],
    [
      51,
      4,
      -11,
      0.97,
      'Calendar',
      'Calendar',
      '#7652de',
      '<strong>Monday</strong><div class="event">9:30　Team sync</div><div class="event">11:00　Client call</div>',
    ],
    [
      1040,
      553,
      -12,
      1.07,
      'FileText',
      'Proposal.doc',
      '#3679ef',
      '<strong>Client proposal</strong><p></p><p></p><p></p>',
    ],
    [
      -63,
      240,
      -6,
      0.73,
      'Mail',
      'Mail',
      '#fa5b52',
      '<strong>Inbox</strong><b>42</b><ul><li>Re: Final numbers</li><li>Proposal due today</li><li>Quick question</li></ul>',
    ],
    [
      1151,
      59,
      14,
      0.86,
      'Clock',
      'Reminders',
      '#ea6565',
      '<strong>Due today</strong><ul><li>Send proposal</li></ul>',
    ],
    [
      -68,
      563,
      -14,
      1,
      'Blocks',
      'Design',
      '#d63884',
      '<strong>Launch assets</strong><p></p><p></p>',
    ],
  ].map(([x, y, angle, size, icon, title, color, html]) => {
    const el = document.createElement('div');
    el.className = 'window';
    el.style.setProperty('--accent', color);
    el.innerHTML = `<header><em></em><div><i data-i="${icon}"></i>${title}<i class="right" data-i="X" data-s="18"></i></div>＋</header><article>${html}</article>`;
    $('clutter').append(el);
    return { el, x, y, angle, size };
  });
  hydrateIcons(document);
  const show = (id, opacity, transform = '') => {
    const style = $(id).style;
    style.opacity = String(opacity);
    style.visibility = opacity > 0 ? 'visible' : 'hidden';
    style.transform = transform;
  };
  const pose = (x, y, s = 1) => `translate3d(${x}px,${y}px,0) scale(${s})`;
  const rise = (id, p, dy = 35) => show(id, p, pose(0, (1 - p) * dy, 0.97 + 0.03 * p));

  function opening(t) {
    // Negative time brings the first composition back before the loop boundary.
    const time = !exporting && t > 35 ? t - duration : t;
    const enter = ramp(time, -0.7, 0.7, inOutCubic);
    const exit = ramp(time, 2.44, 0.62, inOutCubic);
    show('opening', enter * (1 - exit));
    if (enter === 0 || exit === 1) {
      return;
    }
    windows.forEach(({ el, x, y, angle, size }, i) => {
      const fly = ramp(time, 2.07 + i * 0.027, 0.58, inCubic);
      const distance = 1 + (1 - enter) * 0.85 + fly * 1.8;
      const drift = 1 + 0.012 * time;
      const left = ((x + 235 - 720) * distance) / drift + 485;
      const top = ((y + 110 - 405) * distance) / drift + 295 + 10 * Math.sin(time * 1.7 + i);
      el.style.transform = `${pose(left, top, size * drift * (1 + fly * 0.4))} rotate(${angle + 2 * Math.sin(i + time) + angle * fly}deg)`;
    });
    const press = bump(time, 1.94, 0.36);
    show(
      'hook',
      1 - ramp(time, 2.11, 0.27),
      pose(0, 0, 1 + time * 0.016 + ramp(time, 2.08, 0.5, inCubic))
    );
    $('hook').querySelector('.keys').style.transform = pose(0, 8 * press, 1 - 0.06 * press);
  }

  const refreshAt = 11.35;
  const favoriteAt = 14.4;
  const playAt = 17.12;
  const oceanAt = 18.87;
  const mountainsAt = 20.6;
  const photoFade = 0.9;
  const snoozeAt = 34.8;
  const controls = [
    [playAt, 'play'],
    [oceanAt, 'photo'],
    [mountainsAt, 'photo'],
  ];

  function backdrop(t) {
    const mountains =
      ramp(t, mountainsAt, photoFade, inOutCubic) * (1 - ramp(t, 34.98, 1.4, inOutCubic));
    const ocean =
      ramp(t, oceanAt, photoFade, inOutCubic) * (1 - ramp(t, mountainsAt + photoFade, 0.6));
    const zoom = ramp(t, 4.95, 1.15, inOutCubic) * (1 - ramp(t, 8.89, 1.35, inOutCubic));
    const night = t > 35 ? Math.min(t - duration, exporting ? -2 : 0) : t;
    const darkness = kf(night, [
      [-4, 0.4],
      [-2, 0.32],
      [-0.1, 0.78],
      [2.14, 0.78],
      [3.24, 0.05],
      [5, 0.05],
      [6, 0.43],
      [9, 0.43],
      [9.6, 0.51],
      [15.5, 0.51],
      [16.5, 0.34],
      [oceanAt, 0.34],
      [oceanAt + photoFade, 0.44],
      [mountainsAt, 0.44],
      [mountainsAt + photoFade, 0.41],
      [25.9, 0.41],
      [26.95, 0.48],
      [31.5, 0.48],
      [32, 0.4],
      [35, 0.4],
    ]);
    show(
      'harbor',
      1,
      pose(-55 * zoom, 0, 1.04 + 0.19 * zoom + 0.035 * Math.cos((2 * Math.PI * t) / duration))
    );
    show('ocean', ocean, pose(0, 0, 1.12 - 0.1 * ramp(t, oceanAt, 2.6)));
    show('mountains', mountains, pose(0, 0, 1 + 0.085 * ramp(t, mountainsAt, 15, inOutCubic)));
    show('shade', darkness);
    const burst = ramp(t, 2.08, 1.1, inOutCubic);
    show('sunrise', 0.72 * bump(t, 2.08, 1.12), pose(0, 0, 0.12 + burst * 2.1));
  }

  const clicks = [
    [7.17, 'move'],
    [refreshAt, 'refresh'],
    [favoriteAt, 'favorite'],
    ...controls,
    [24.05, 'tick'],
    [28.18, 'reveal'],
    [31.1, 'good'],
    [snoozeAt, 'snooze'],
  ];
  function home(t) {
    const done = t >= 24.4;
    const appear = done ? window01(t, 24.45, 26.32, 0.48) : window01(t, 2.82, 9, 0.45);
    show('home', appear);
    if (!appear) {
      return;
    }
    const zoom = ramp(t, 4.94, 1.03, inOutCubic);
    const move = ramp(t, 7.17, 0.57, inOutCubic);
    const complete = ramp(t, 24.6, 0.62);
    const full = done ? complete : 1 - zoom;
    const h = 565 - 147 * move;
    const scale = done ? 1.36 - 0.18 * complete : 0.86 + 0.31 * zoom;
    const cx = done ? 720 : 720 + 280 * zoom;
    const cy = done ? 405 : 348 + 55 * zoom;
    const dy = done ? 0 : 42 * (1 - ramp(t, 2.82, 0.68));
    show('goals', 1, pose(cx - 305, cy - h / 2 + dy, scale));
    $('goals').style.height = `${h}px`;
    show('tools', done ? 0 : full);
    show('quote', done ? 0 : full * ramp(t, 3.21, 0.53), pose(0, 32 * (1 - ramp(t, 3.21, 0.53))));
    rise('pickup', done ? 0 : zoom);
    show('unfinished', 1 - ramp(t, 7.17, 0.21));
    show('yesterday', 1 - ramp(t, 7.17, 0.17));
    show('add', 1 - bump(t, 7.17, 0.57) ** 0.5, pose(0, 76 * move));
    const proposal = $('proposal');
    proposal.style.top = `${422 - 154 * move}px`;
    proposal.style.height = `${82 - 18 * move}px`;
    proposal.style.paddingBottom = `${22 * (1 - move)}px`;
    proposal.classList.toggle('done', done);
    const emphasis = window01(t, 7.24, 8.64, 0.26);
    proposal.style.backgroundColor = `rgba(255,255,255,${0.06 + 0.16 * emphasis})`;
    const pressed = bump(t, 7.08, 0.23);
    $('move').style.backgroundColor = `rgba(255,255,255,${0.18 * zoom + pressed * 0.14})`;
    $('move').style.transform = `scale(${1 - 0.06 * pressed})`;
    $('progress').style.strokeDasharray = `${1 - (move * (1 - complete)) / 3} 1`;
    $('count').textContent = done ? '3/3' : t < 7.4 ? '2/2' : '2/3';
    $('subtitle').textContent =
      done || t < 7.4 ? 'All done — well earned' : '1 to go — keep your momentum';
  }

  function quotes(t) {
    const visible = window01(t, 9.02, 21.12, 0.48);
    show('quotes', visible);
    if (!visible) {
      return;
    }
    const swap = ramp(t, refreshAt, 0.56, inOutCubic);
    const settle = ramp(t, 15.32, 0.91, inOutCubic);
    show('first', 1 - swap, pose(0, 30 * (1 - visible) - 40 * swap));
    show('second', swap, pose(0, 32 * (1 - swap) + 224 * settle, 1 - 0.68 * settle));
    // Give viewers a beat to finish the familiar line themselves.
    show('completion', ramp(t, 12.55, 0.44));
    show('attribution', ramp(t, 12.74, 0.4));
    show('quote-actions', 1 - ramp(t, 15.23, 0.32));
    $('refresh').style.transform = `rotate(${swap * 360}deg)`;
    $('favorite').classList.toggle('saved', t >= favoriteAt);
    $('favorite').style.transform = `scale(${1 + 0.19 * bump(t, favoriteAt, 0.36)})`;
  }

  function focus(t) {
    const p = window01(t, 15.92, 24.28, 0.46);
    show('focus', p);
    if (!p) {
      return;
    }
    const elapsed = kf(t, [
      [playAt, 0],
      [20.7, 4],
      [23.55, 1493],
      [24.5, 1494],
    ]);
    const left = 1500 - Math.round(elapsed);
    $('digits').textContent =
      `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
    setIcon($('play'), t < playAt ? 'Play' : 'Pause', 35);
    $('tick').classList.toggle('checked', t >= 24.05);
    const push = ramp(t, 21.12, 2.04, inOutCubic);
    show('clock', 1, pose(0, 13 * push, 1 + 0.17 * push));
    show('current', 1, pose(0, 46 * push, 1 + 0.42 * push));
    const tip = window01(t, 18.01, oceanAt, 0.18);
    show('photo-tip', tip, 'translateX(-50%)');
    show('transport', 1 - push, pose(0, 35 * push));
    show('sound', 1 - push);
    for (const [at, id] of controls) {
      if (id === 'photo' && at !== (t < (oceanAt + mountainsAt) / 2 ? oceanAt : mountainsAt)) {
        continue;
      }
      const press = bump(t, at - 0.12, 0.27);
      $(id).style.transform = `scale(${1 - press * 0.11})`;
      $(id).style.backgroundColor =
        `rgba(255,255,255,${(id === 'play' ? 0.21 : 0.1) + 0.23 * window01(t, at - 0.42, at + 0.12, 0.2)})`;
    }
  }

  function finish(t) {
    const review = window01(t, 26.54, 31.36, 0.42);
    show('break', review, pose(0, 30 * (1 - review)));
    const answer = ramp(t, 28.18, 0.3);
    show('question', 1 - answer);
    rise('answer', answer, 22);
    $('good').style.backgroundColor = `rgba(50,198,140,${0.16 + 0.57 * ramp(t, 30.68, 0.29)})`;
    const reminder = window01(t, 31.58, 35.23, 0.39);
    show('reminders', reminder);
    const enter = ramp(t, 31.74, 0.55, outBack);
    const exit = ramp(t, snoozeAt + 0.13, 0.36, inCubic);
    show(
      'prompt',
      Math.min(1, enter) * (1 - exit),
      pose(0, 56 * (1 - enter + exit), 0.94 + 0.06 * enter)
    );
    const ring = bump(t, 31.84, 0.83);
    $('bell').style.transform = `rotate(${ring * 13 * Math.sin((t - 31.84) * 24)}deg)`;
    $('snooze').style.backgroundColor = `rgba(255,112,116,${0.16 + 0.28 * ramp(t, 34.42, 0.3)})`;
    $('snooze').style.transform = `scale(${1 - 0.08 * bump(t, snoozeAt - 0.08, 0.21)})`;
    const end = exporting ? ramp(t, 35.56, 0.45) : window01(t, 35.56, 38.1, 0.45);
    show('outro', end, pose(0, 0, 1 + 0.034 * ramp(t, 35.5, 3)));
    for (const [index, el] of [...$('outro').children].entries()) {
      const a = ramp(t, 35.56 + index * 0.14, 0.55);
      el.style.opacity = String(a);
      el.style.transform = pose(0, (1 - a) * 35);
    }
  }

  let scale = 1;
  function fit() {
    scale = Math.min(innerWidth / W, innerHeight / H);
    $('stage').style.transform = pose(
      (innerWidth - W * scale) / 2,
      (innerHeight - H * scale) / 2,
      scale
    );
  }
  fit();
  window.addEventListener('resize', fit);

  function cursor(t) {
    const betweenControls = t > playAt && t < oceanAt;
    const overPhoto = t >= oceanAt && t < mountainsAt;
    const click = clicks.find(([at]) => {
      const lead = at === oceanAt || at === mountainsAt ? 1.2 : 1.01;
      return t >= at - lead && t < at + 0.65;
    });
    if (!click) {
      show('cursor', 0);
      show('ripple', 0);
      return;
    }
    const [at, id] = click;
    const dt = t - at;
    const rect = $(id).getBoundingClientRect();
    const x = (rect.left + rect.width * 0.5 - innerWidth / 2) / scale + W / 2;
    const y =
      (rect.top + rect.height * 0.5 - innerHeight / 2) / scale +
      H / 2 -
      (id === 'move' ? 73.5 * ramp(dt, 0, 0.57, inOutCubic) : 0);
    const approach = 1 - ramp(dt, -1, 0.79, inOutCubic);
    const travel = ramp(t, playAt + 0.22, 0.69, inOutCubic);
    const retreat = ramp(dt, 0.22, 0.47, inCubic);
    const d = overPhoto ? 0 : approach + retreat;
    const push = bump(dt, -0.09, 0.21);
    show(
      'cursor',
      betweenControls || overPhoto ? 1 : window01(dt, -1, 0.3, 0.29),
      betweenControls
        ? pose(613.5 + 216 * travel, 703 - 45 * Math.sin(Math.PI * travel), 1 - 0.18 * push)
        : pose(x - 4 + 160 * d, y - 4 + 105 * d * d, 1 - 0.18 * push)
    );
    const ripple = ramp(dt, 0, 0.47);
    show('ripple', dt < 0 ? 0 : 1 - ripple, pose(x - 30, y - 30, 0.95 + 1.5 * ripple));
  }

  function seek(t) {
    backdrop(t);
    opening(t);
    home(t);
    quotes(t);
    focus(t);
    finish(t);
    cursor(t);
    $('stage').style.visibility = 'visible';
  }
  const sfx = [
    ...clicks.map(([t]) => ({ t, kind: 'click' })),
    { t: 2.05, kind: 'key' },
    ...[2.12, 5.02, 9, 15.45, oceanAt, mountainsAt, 24.27, 31.35, 35.18].map((t) => ({
      t,
      kind: 'whoosh',
    })),
    ...[7.48, favoriteAt, 24.12, 31.17, 31.88].map((t) => ({ t, kind: 'pop' })),
  ];
  const fontsLoaded = Promise.all(
    [
      '500 80px Newsreader',
      '600 55px Poppins',
      '400 20px Inter',
      '500 24px Inter',
      '600 24px Inter',
      '700 24px Inter',
    ].map((font) => document.fonts.load(font))
  );
  const ready = (async () => {
    const fonts = await fontsLoaded;
    await Promise.all([...document.images].map((image) => image.decode()));
    return { fontsOk: fonts.every((faces) => faces.length > 0) };
  })();
  window.promo = { seek, duration, ready, sfx, scenes: scenes.map((scene) => scene.id) };

  const params = new URLSearchParams(location.search);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let now = Number(params.get('t') ?? (motion.matches ? 4 : 0));
  let playing = !motion.matches;
  let visible = true;
  let started = false;
  let frame;
  let previous;
  let reported = -1;
  const report = () => {
    if (parent !== window) {
      parent.postMessage({ type: 'promo-time', t: now, duration, playing }, '/');
    }
    reported = now;
  };
  function loop(time) {
    if (previous !== undefined) {
      now = (now + (time - previous) / 1000) % duration;
    }
    previous = time;
    seek(now);
    if (Math.abs(now - reported) > 0.2) {
      report();
    }
    frame = requestAnimationFrame(loop);
  }
  function sync() {
    if (!started) {
      return;
    }
    cancelAnimationFrame(frame);
    previous = undefined;
    seek(now);
    report();
    if (visible && playing && !document.hidden) {
      frame = requestAnimationFrame(loop);
    }
  }
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin || event.source !== parent) {
      return;
    }
    const data = event.data;
    if (data?.type === 'promo-visible') {
      visible = data.visible;
    } else if (data?.type === 'promo-seek') {
      now = playing ? data.t : data.still;
    } else if (data?.type === 'promo-toggle') {
      playing = !playing;
    } else {
      return;
    }
    sync();
  });
  motion.addEventListener('change', () => {
    playing = !motion.matches;
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  function start() {
    if (params.has('t') || exporting) {
      seek(now);
      return;
    }
    started = true;
    sync();
  }
  ready.catch((error) => {
    console.warn('Cuewise promo: asset unavailable', error);
    if (!exporting) {
      for (const image of document.images) {
        if (image.complete && !image.naturalWidth) {
          image.hidden = true;
        }
      }
    }
  });
  const openingReady = exporting ? ready : Promise.all([fontsLoaded, $('harbor').decode()]);
  openingReady.then(start, () => {
    if (!exporting) {
      start();
    }
  });
})();
