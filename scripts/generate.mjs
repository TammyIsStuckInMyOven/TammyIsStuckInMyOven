import { mkdir, writeFile } from 'node:fs/promises'

const { sin, cos, PI } = Math
const TAU = PI * 2

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const r2 = (n) => Math.round(n * 100) / 100
const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

const themes = {
  dark: {
    bg: '#09090b',
    cardBg: '#0c0c0f',
    border: '#27272a',
    fg: '#f4f4f5',
    body: '#a1a1aa',
    muted: '#71717a',
    soft: '#52525b',
    gold: '#edc692',
    honey: '#d9af70',
    ivory: '#fff4d8',
    slate: '#8c99ad',
    slateDim: '#3f4654',
    wingDark: '#1b1c24',
    wingMid: '#4c5161',
    wingGold: '#cbb286',
    glowOpacity: 0.16,
  },
  light: {
    bg: '#ffffff',
    cardBg: '#fafafa',
    border: '#e4e4e7',
    fg: '#18181b',
    body: '#52525b',
    muted: '#71717a',
    soft: '#a1a1aa',
    gold: '#9a6520',
    honey: '#8a591c',
    ivory: '#3f3f46',
    slate: '#64748b',
    slateDim: '#cbd5e1',
    wingDark: '#3f4452',
    wingMid: '#7d8699',
    wingGold: '#b88a4a',
    glowOpacity: 0.12,
  },
}

const FONT_SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"
const FONT_MONO = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"

// Exact butterfly wing contours from websites-fire/src/motion/art.ts
const UPPER_WING =
  'M2 -6 C16 -38 56 -81 106 -100 C124 -107 145 -111 159 -110 C164 -109 158 -96 156 -90 Q150 -85 152 -76 Q144 -72 145 -63 Q136 -60 137 -50 Q128 -46 128 -36 Q117 -34 117 -24 Q107 -24 106 -15 Q97 -14 93 -7 Q83 -7 78 0 Q68 0 61 5 Q43 10 23 8 L3 5Z'
const LOWER_WING =
  'M3 0 C28 -4 67 -6 95 -15 Q111 -9 111 2 Q104 6 106 16 Q97 21 99 29 Q89 33 90 42 Q79 45 82 57 Q73 63 81 77 C87 89 98 104 97 115 Q93 120 88 112 C83 103 72 83 62 77 Q53 71 47 82 Q37 81 33 72 Q27 78 20 70 Q11 68 10 53 L5 32Z'

function makeHero(mode) {
  const c = themes[mode]
  const rand = mulberry32(20261216)

  // 1. DNA double helix particles (tilted gently on center-right, dissolving upward-right)
  const helixDots = []
  const cx0 = 548
  const cy0 = 132
  const tilt = -0.22
  const ct = cos(tilt)
  const st = sin(tilt)
  const rot = (lx, ly) => [cx0 + lx * ct - ly * st, cy0 + lx * st + ly * ct]

  const steps = 64
  for (let i = 0; i < steps; i++) {
    const u = i / (steps - 1) // 0..1 bottom to top
    const ly = 112 - u * 224
    const phase = u * TAU * 2.15 + 0.4
    const amp = 31 * (1 - 0.12 * u)
    // Dissolve strength near top where particles drift toward butterfly
    const dissolve = u > 0.72 ? (u - 0.72) / 0.28 : 0

    for (const strand of [0, 1]) {
      const ang = phase + strand * PI
      const lx = sin(ang) * amp
      const depth = (cos(ang) + 1) * 0.5 // 0 back .. 1 front
      const [px, py] = rot(lx, ly)
      const driftX = dissolve * dissolve * (26 + rand() * 38)
      const driftY = -dissolve * (6 + rand() * 14)
      const x = r2(px + driftX + (rand() - 0.5) * 2.6)
      const y = r2(py + driftY + (rand() - 0.5) * 2.6)
      const rad = r2(0.85 + depth * 1.15 + (rand() - 0.5) * 0.25)
      const op = r2((0.22 + depth * 0.68) * (1 - dissolve * 0.35))
      const fill = strand === 0 ? c.ivory : c.slate
      const cls = i % 5 === 0 ? ' class="p1"' : i % 7 === 0 ? ' class="p2"' : ''
      helixDots.push(`<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}" opacity="${op}"${cls}/>`)
    }

    // Base-pair rungs every 4 steps
    if (i % 4 === 0 && u > 0.05 && u < 0.92) {
      const x1 = sin(phase) * amp
      const x2 = sin(phase + PI) * amp
      const rungPts = 6
      for (let k = 1; k < rungPts; k++) {
        const f = k / rungPts
        const lx = x1 + (x2 - x1) * f
        const [px, py] = rot(lx, ly)
        const x = r2(px + (rand() - 0.5) * 1.4)
        const y = r2(py + (rand() - 0.5) * 1.4)
        const op = r2(0.24 + (1 - Math.abs(f - 0.5) * 1.4) * 0.36)
        helixDots.push(`<circle cx="${x}" cy="${y}" r="0.95" fill="${c.honey}" opacity="${op}"/>`)
      }
    }
  }

  // 2. Flowing particle stream bridging helix -> butterfly
  const streamDots = []
  for (let i = 0; i < 62; i++) {
    const t = i / 61
    // Cubic Bezier from upper helix (585, 76) -> butterfly center (762, 128)
    const p0 = [565, 86], p1 = [635, 42], p2 = [695, 168], p3 = [756, 126]
    const mt = 1 - t
    const bx = mt ** 3 * p0[0] + 3 * mt ** 2 * t * p1[0] + 3 * mt * t ** 2 * p2[0] + t ** 3 * p3[0]
    const by = mt ** 3 * p0[1] + 3 * mt ** 2 * t * p1[1] + 3 * mt * t ** 2 * p2[1] + t ** 3 * p3[1]
    const spread = 8 + sin(t * PI) * 28
    const x = r2(bx + (rand() - 0.5) * spread * 1.4)
    const y = r2(by + (rand() - 0.5) * spread)
    const rad = r2(0.75 + rand() * 1.35)
    const op = r2(0.18 + sin(t * PI) * 0.58 * (0.5 + rand() * 0.5))
    const palette = [c.ivory, c.gold, c.slate]
    const fill = palette[Math.floor(rand() * palette.length)]
    const cls = i % 3 === 0 ? ' class="p1"' : i % 3 === 1 ? ' class="p2"' : ' class="p3"'
    streamDots.push(`<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}" opacity="${op}"${cls}/>`)
  }

  // 3. Ambient stardust motes around right canvas
  const dust = []
  for (let i = 0; i < 36; i++) {
    const x = r2(465 + rand() * 415)
    const y = r2(18 + rand() * 224)
    const rad = r2(0.6 + rand() * 1.1)
    const op = r2(0.12 + rand() * 0.34)
    const fill = i % 2 === 0 ? c.gold : c.slate
    const cls = i % 2 === 0 ? ' class="p2"' : ' class="p3"'
    dust.push(`<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}" opacity="${op}"${cls}/>`)
  }

  // 4. Shimmering scale particles clustered on butterfly wings (local wing coords)
  const wingScales = []
  for (let i = 0; i < 42; i++) {
    const upper = i < 26
    const u = rand()
    const v = rand()
    const lx = upper ? 18 + u * 124 : 14 + u * 82
    const ly = upper ? -12 - u * 78 + (v - 0.5) * 44 : 6 + u * 74 + (v - 0.5) * 34
    const rad = r2(0.9 + rand() * 1.6)
    const op = r2(0.28 + rand() * 0.56)
    const fill = i % 3 === 0 ? c.ivory : i % 3 === 1 ? c.gold : c.slate
    for (const sx of [1, -1]) {
      wingScales.push(`<circle cx="${r2(lx * sx)}" cy="${r2(ly)}" r="${rad}" fill="${fill}" opacity="${op}"/>`)
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 260" width="900" height="260" role="img" aria-label="Abdullah Al Zubaidi — Biological Sciences at UCalgary">
  <defs>
    <clipPath id="frame"><rect x="0.5" y="0.5" width="899" height="259" rx="14"/></clipPath>
    <radialGradient id="aura" cx="78%" cy="48%" r="34%">
      <stop offset="0%" stop-color="${c.gold}" stop-opacity="${c.glowOpacity}"/>
      <stop offset="55%" stop-color="${c.slate}" stop-opacity="${r2(c.glowOpacity * 0.4)}"/>
      <stop offset="100%" stop-color="${c.bg}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="wingUp" x1="0%" y1="100%" x2="95%" y2="5%">
      <stop offset="0%" stop-color="${c.wingDark}" stop-opacity="0.88"/>
      <stop offset="48%" stop-color="${c.wingMid}" stop-opacity="0.62"/>
      <stop offset="82%" stop-color="${c.wingGold}" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="${c.ivory}" stop-opacity="0.45"/>
    </linearGradient>
    <linearGradient id="wingLo" x1="0%" y1="0%" x2="80%" y2="100%">
      <stop offset="0%" stop-color="${c.wingDark}" stop-opacity="0.85"/>
      <stop offset="55%" stop-color="${c.slate}" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="${c.wingGold}" stop-opacity="0.45"/>
    </linearGradient>
  </defs>
  <style>
    .neko { font: 400 12.5px ${FONT_MONO}; fill: ${c.muted}; }
    .name { font: 600 32px ${FONT_SANS}; fill: ${c.fg}; letter-spacing: -0.8px; }
    .sub  { font: 400 14.5px ${FONT_SANS}; fill: ${c.body}; }
    .bio  { font: 400 13.5px ${FONT_SANS}; fill: ${c.muted}; }
    .meta { font: 400 12px ${FONT_MONO}; fill: ${c.gold}; }
    .meta-dim { font: 400 12px ${FONT_MONO}; fill: ${c.muted}; }
    @keyframes float { 0%, 100% { transform: translate(762px, 128px) rotate(-17deg) scale(0.55); } 50% { transform: translate(762px, 122px) rotate(-15.5deg) scale(0.56); } }
    @keyframes pulse { 0%, 100% { opacity: 0.35; } 50% { opacity: 0.95; } }
    .bfly { animation: float 7.5s ease-in-out infinite; }
    .p1 { animation: pulse 4.6s ease-in-out infinite; }
    .p2 { animation: pulse 6.2s ease-in-out 1.4s infinite; }
    .p3 { animation: pulse 5.4s ease-in-out 2.8s infinite; }
  </style>
  <g clip-path="url(#frame)">
    <rect width="900" height="260" fill="${c.bg}"/>
    <rect width="900" height="260" fill="url(#aura)"/>

    <!-- Ambient motes, DNA double helix & transition stream -->
    <g>${dust.join('')}</g>
    <g>${helixDots.join('')}</g>
    <g>${streamDots.join('')}</g>

    <!-- Signature Butterfly (exact portfolio wing silhouette) -->
    <g class="bfly" transform="translate(762 128) rotate(-17) scale(0.55)">
      <!-- Right wings -->
      <path d="${UPPER_WING}" fill="url(#wingUp)" stroke="${c.gold}" stroke-opacity="0.55" stroke-width="1.4"/>
      <path d="${LOWER_WING}" fill="url(#wingLo)" stroke="${c.slate}" stroke-opacity="0.55" stroke-width="1.3"/>
      <!-- Left wings (mirrored) -->
      <g transform="scale(-1 1)">
        <path d="${UPPER_WING}" fill="url(#wingUp)" stroke="${c.gold}" stroke-opacity="0.55" stroke-width="1.4"/>
        <path d="${LOWER_WING}" fill="url(#wingLo)" stroke="${c.slate}" stroke-opacity="0.55" stroke-width="1.3"/>
      </g>
      <!-- Delicate veins -->
      <g stroke="${c.ivory}" stroke-opacity="0.3" stroke-width="0.9" fill="none">
        <path d="M4 -8 C36 -30 84 -62 142 -96"/>
        <path d="M6 -2 C48 -18 92 -34 134 -54"/>
        <path d="M5 4 C34 18 60 44 82 88"/>
        <path d="M-4 -8 C-36 -30 -84 -62 -142 -96"/>
        <path d="M-6 -2 C-48 -18 -92 -34 -134 -54"/>
        <path d="M-5 4 C-34 18 -60 44 -82 88"/>
      </g>
      <!-- Stippled wing scales -->
      <g>${wingScales.join('')}</g>
      <!-- Body & antennae -->
      <ellipse cx="0" cy="4" rx="4.2" ry="30" fill="${c.ivory}" opacity="0.88"/>
      <circle cx="0" cy="-27" r="4.5" fill="${c.gold}" opacity="0.92"/>
      <path d="M-2 -31 Q-14 -58 -28 -68 M2 -31 Q14 -58 28 -68" fill="none" stroke="${c.gold}" stroke-width="1.3" stroke-linecap="round" opacity="0.72"/>
    </g>

    <!-- Editorial Typography -->
    <text x="46" y="64" class="neko">(=^･ω･^=)</text>
    <text x="46" y="106" class="name">Abdullah Al Zubaidi</text>
    <text x="46" y="136" class="sub">BSc Biological Sciences · University of Calgary</text>
    <text x="46" y="160" class="bio">Building minimal web apps, campus tools, and small interactive games.</text>

    <line x1="46" y1="186" x2="82" y2="186" stroke="${c.gold}" stroke-width="1.5" stroke-linecap="round" opacity="0.8"/>
    <text x="46" y="212" class="meta">abdulla.one<tspan class="meta-dim">  ·  calgary, ab</tspan></text>
  </g>
  <rect x="0.5" y="0.5" width="899" height="259" rx="14" fill="none" stroke="${c.border}"/>
</svg>`
}

function makeCard(mode, spec) {
  const c = themes[mode]
  const art = spec.art(c)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 436 148" width="436" height="148" role="img" aria-label="${esc(spec.title)} — ${esc(spec.line1)} ${esc(spec.line2)}">
  <defs>
    <clipPath id="clip-${spec.id}"><rect x="0.5" y="0.5" width="435" height="147" rx="12"/></clipPath>
  </defs>
  <style>
    .title { font: 600 17px ${FONT_SANS}; fill: ${c.fg}; letter-spacing: -0.3px; }
    .path  { font: 400 11.5px ${FONT_MONO}; fill: ${c.gold}; }
    .desc  { font: 400 13px ${FONT_SANS}; fill: ${c.body}; }
    .stack { font: 400 11px ${FONT_MONO}; fill: ${c.muted}; }
    @keyframes blink { 0%, 100% { opacity: 0.35; } 50% { opacity: 1; } }
    @keyframes ripple { 0% { r: 8px; opacity: 0.65; } 100% { r: 30px; opacity: 0; } }
    .glow { animation: blink 3.8s ease-in-out infinite; }
    .rip1 { animation: ripple 4.2s ease-out infinite; }
    .rip2 { animation: ripple 4.2s ease-out 2.1s infinite; }
  </style>
  <g clip-path="url(#clip-${spec.id})">
    <rect width="436" height="148" fill="${c.cardBg}"/>
    <!-- Right mini artwork -->
    <g transform="translate(308 16)">${art}</g>
    <!-- Left editorial copy -->
    <text x="24" y="38" class="title">${esc(spec.title)}</text>
    <text x="24" y="56" class="path">${esc(spec.path)}</text>
    <text x="24" y="83" class="desc">${esc(spec.line1)}</text>
    <text x="24" y="101" class="desc">${esc(spec.line2)}</text>
    <text x="24" y="127" class="stack">${esc(spec.stack)}</text>
  </g>
  <rect x="0.5" y="0.5" width="435" height="147" rx="12" fill="none" stroke="${c.border}"/>
</svg>`
}

const cards = [
  {
    id: 'tunnels',
    title: 'tunnels',
    path: 'abdulla.one/tunnels',
    line1: 'UCalgary indoor routes, on-device sign',
    line2: 'reading, library rooms & study spots.',
    stack: 'JavaScript · Workers · Tesseract.js',
    art: (c) => `
      <!-- Subtle campus network background edges -->
      <g stroke="${c.slateDim}" stroke-width="1.2" fill="none" opacity="0.65">
        <path d="M12 22 L48 16 L88 26 L104 62"/>
        <path d="M48 16 L40 58 L16 92"/>
        <path d="M40 58 L80 68 L98 100"/>
        <path d="M16 92 L58 104 L98 100"/>
      </g>
      <!-- Highlighted warm indoor route -->
      <path d="M16 92 L40 58 L80 68 L88 26" fill="none" stroke="${c.gold}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <!-- Inactive nodes -->
      <g fill="${c.slate}" opacity="0.55">
        <circle cx="12" cy="22" r="2.6"/>
        <circle cx="48" cy="16" r="2.6"/>
        <circle cx="104" cy="62" r="2.6"/>
        <circle cx="58" cy="104" r="2.6"/>
        <circle cx="98" cy="100" r="2.6"/>
      </g>
      <!-- Active route nodes -->
      <circle cx="16" cy="92" r="4" fill="${c.ivory}"/>
      <circle cx="40" cy="58" r="3.4" fill="${c.gold}"/>
      <circle cx="80" cy="68" r="3.4" fill="${c.gold}"/>
      <circle cx="88" cy="26" r="4.5" fill="${c.gold}" class="glow"/>
      <circle cx="88" cy="26" r="9" fill="none" stroke="${c.gold}" stroke-width="1" opacity="0.45"/>
    `,
  },
  {
    id: 'koi',
    title: 'koi',
    path: 'abdulla.one/koi',
    line1: 'Six hard aim, reaction, memory &',
    line2: 'tracking games with global boards.',
    stack: 'TypeScript · Workers · D1 · Canvas',
    art: (c) => `
      <!-- Concentric water ripples -->
      <circle cx="62" cy="58" r="14" fill="none" stroke="${c.gold}" stroke-width="1" class="rip1"/>
      <circle cx="62" cy="58" r="22" fill="none" stroke="${c.slate}" stroke-width="0.9" class="rip2"/>
      <circle cx="62" cy="58" r="40" fill="none" stroke="${c.slateDim}" stroke-width="0.8" stroke-dasharray="3 5" opacity="0.5"/>
      <!-- Graceful S-curved koi silhouette with flowing fins & barbels -->
      <g transform="translate(60 58) rotate(-30)">
        <!-- Flowing pectoral fins -->
        <path d="M8 -7 C2 -22 14 -27 21 -12 C17 -7 12 -6 8 -7 Z" fill="${c.slate}" opacity="0.48"/>
        <path d="M7 8 C0 22 12 26 19 12 C15 8 11 7 7 8 Z" fill="${c.slate}" opacity="0.48"/>
        <!-- Flowing forked tail -->
        <path d="M-21 4 C-34 2 -43 -9 -47 -4 C-41 3 -39 8 -46 16 C-39 19 -31 11 -21 7 Z" fill="${c.slate}" opacity="0.65"/>
        <!-- Sleek S-curved body -->
        <path d="M-22 5 C-12 0 -4 -10 12 -10 C24 -10 34 -4 35 1 C34 7 23 11 10 9 C-3 7 -11 10 -22 5 Z" fill="${c.ivory}" opacity="0.9"/>
        <!-- Kohaku gold-vermilion markings -->
        <path d="M18 -8 C25 -7 30 -3 30 1 C28 5 22 6 16 4 C14 0 15 -5 18 -8 Z" fill="${c.gold}" opacity="0.92"/>
        <ellipse cx="1" cy="-1" rx="7.5" ry="4.5" fill="${c.honey}" opacity="0.82"/>
        <circle cx="-11" cy="4" r="2.6" fill="${c.gold}" opacity="0.72"/>
        <!-- Delicate barbels -->
        <path d="M33 -2 Q39 -6 41 -4 M33 4 Q39 8 41 6" fill="none" stroke="${c.gold}" stroke-width="0.9" stroke-linecap="round" opacity="0.75"/>
      </g>
    `,
  },
  {
    id: 'drivebox',
    title: 'drivebox',
    path: 'abdulla.one/drivebox',
    line1: 'Private clip & file host with resumable',
    line2: 'Drive uploads, trim & short links.',
    stack: 'TypeScript · Workers · KV · Drive',
    art: (c) => `
      <!-- Minimal frame outline -->
      <rect x="10" y="18" width="96" height="60" rx="7" fill="none" stroke="${c.slateDim}" stroke-width="1.2"/>
      <!-- Clean waveform bars inside clip -->
      <g fill="${c.slate}" opacity="0.65">
        <rect x="22" y="43" width="3" height="12" rx="1.5"/>
        <rect x="30" y="35" width="3" height="28" rx="1.5"/>
        <rect x="38" y="29" width="3" height="40" rx="1.5" fill="${c.gold}"/>
        <rect x="46" y="38" width="3" height="22" rx="1.5" fill="${c.gold}"/>
        <rect x="54" y="32" width="3" height="34" rx="1.5" fill="${c.gold}"/>
        <rect x="62" y="40" width="3" height="18" rx="1.5" fill="${c.ivory}"/>
        <rect x="70" y="34" width="3" height="30" rx="1.5"/>
        <rect x="78" y="41" width="3" height="16" rx="1.5"/>
        <rect x="86" y="37" width="3" height="24" rx="1.5"/>
        <rect x="94" y="44" width="3" height="10" rx="1.5"/>
      </g>
      <!-- Resumable upload track -->
      <line x1="12" y1="94" x2="104" y2="94" stroke="${c.slateDim}" stroke-width="2" stroke-linecap="round"/>
      <line x1="12" y1="94" x2="74" y2="94" stroke="${c.gold}" stroke-width="2" stroke-linecap="round"/>
      <circle cx="74" cy="94" r="3.5" fill="${c.ivory}" class="glow"/>
    `,
  },
  {
    id: 'thin',
    title: 'thin section',
    path: 'abdulla.one/thin',
    line1: 'Mitosis microscope game — spot the',
    line2: 'cell cycle stage in onion root tips.',
    stack: 'JavaScript · Canvas · Workers',
    art: (c) => `
      <!-- Microscope field circle -->
      <circle cx="60" cy="58" r="44" fill="none" stroke="${c.slateDim}" stroke-width="1.3"/>
      <circle cx="60" cy="58" r="37" fill="none" stroke="${c.slateDim}" stroke-width="0.7" stroke-dasharray="2 4" opacity="0.6"/>
      <!-- Surrounding plant cell walls -->
      <g fill="none" stroke="${c.slate}" stroke-width="1" opacity="0.45">
        <rect x="30" y="30" width="22" height="18" rx="3"/>
        <rect x="55" y="28" width="26" height="16" rx="3"/>
        <rect x="26" y="51" width="20" height="24" rx="3"/>
        <rect x="74" y="47" width="20" height="25" rx="3"/>
        <rect x="34" y="78" width="24" height="15" rx="3"/>
        <rect x="61" y="75" width="24" height="16" rx="3"/>
      </g>
      <!-- Interphase nuclei in neighbor cells -->
      <g fill="${c.slate}" opacity="0.45">
        <circle cx="41" cy="39" r="3.2"/>
        <circle cx="68" cy="36" r="3.2"/>
        <circle cx="36" cy="63" r="3.2"/>
        <circle cx="84" cy="59" r="3.2"/>
      </g>
      <!-- Highlighted center cell in metaphase -->
      <rect x="49" y="47" width="22" height="25" rx="4" fill="none" stroke="${c.gold}" stroke-width="1.6"/>
      <!-- Spindle fibers + aligned metaphase chromosomes -->
      <g stroke="${c.gold}" stroke-width="0.7" opacity="0.45">
        <line x1="60" y1="50" x2="54" y2="59.5"/>
        <line x1="60" y1="50" x2="66" y2="59.5"/>
        <line x1="60" y1="69" x2="54" y2="59.5"/>
        <line x1="60" y1="69" x2="66" y2="59.5"/>
      </g>
      <g stroke="${c.ivory}" stroke-width="2" stroke-linecap="round" class="glow">
        <line x1="53" y1="59.5" x2="57" y2="59.5"/>
        <line x1="58.5" y1="59.5" x2="61.5" y2="59.5"/>
        <line x1="63" y1="59.5" x2="67" y2="59.5"/>
      </g>
    `,
  },
]

await mkdir('assets', { recursive: true })
for (const mode of ['dark', 'light']) {
  await writeFile(`assets/hero-${mode}.svg`, makeHero(mode))
  for (const spec of cards) {
    await writeFile(`assets/card-${spec.id}-${mode}.svg`, makeCard(mode, spec))
  }
}
console.log('Generated 10 bespoke dark/light SVGs in assets/')
