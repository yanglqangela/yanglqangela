// The viewBox doubles as a pixel grid. Keep scenery deterministic so the
// still image and animated image always show the same buildings and windows.
export function renderCity({ count, from, to }, mobile, moving) {
  if (!Number.isSafeInteger(count) || count < 0) throw Error('Invalid contribution count')
  const width = mobile ? 332 : 608
  const height = mobile ? 212 : 186
  const shore = height - 38
  const rail = shore - 9
  const wheel = mobile ? 269 : 491
  const moon = mobile ? 272 : 457
  const rnd = random(1989)
  const pick = (n) => Math.floor(rnd() * n)
  const colors = ['#ff83bc', '#4ce6ff', '#c793fa', '#889cff', '#ff939d']
  const scene = []
  const add = (s) => scene.push(s)
  const path = (d, c) => add(`<path fill="${c}" d="${d}"/>`)
  const box = (x, y, w, h, color) => path(pixel(x, y, w, h), color)
  // Record visible window slots separately from the decorative sky and sign lights.
  const windows = []
  const batch = new Map()
  const tile = (x, y, w, h, color) => batch.set(color, (batch.get(color) || '') + pixel(x, y, w, h))
  function paint() {
    for (const [color, d] of batch) path(d, color)
    batch.clear()
  }
  const span = from + ' – ' + to
  const formatted = count.toLocaleString('en-US')
  const title = `${formatted} GitHub contributions · ${span}`
  const outline = `M0 6h3V3h3V0H${width - 6}v3h3v3h3V${height - 6}h-3v3h-3v3H6v-3H3v-3H0Z`

  add(`<defs>
    <clipPath id="edge"><path d="${outline}"/></clipPath>
    <linearGradient id="sky" x2="0" y2="1">
      <stop stop-color="#080e29"/><stop offset=".28" stop-color="#1a2360"/>
      <stop offset=".56" stop-color="#764da0"/><stop offset=".78" stop-color="#eb7c9e"/>
      <stop offset=".93" stop-color="#ffb38d"/>
    </linearGradient>
    <linearGradient id="shade">
      <stop stop-color="#080f2a"/><stop offset=".65" stop-color="#0b1035" stop-opacity=".9"/>
      <stop offset="1" stop-color="#0a0b2e" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="haze">
      <stop stop-color="#ffb980" stop-opacity=".95"/><stop offset=".3" stop-color="#ff93ad" stop-opacity=".54"/>
      <stop offset="1" stop-color="#ac69cf" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="water" x2="0" y2="1">
      <stop stop-color="#502e69"/><stop offset=".4" stop-color="#1a295c"/><stop offset="1" stop-color="#09102b"/>
    </linearGradient>
  </defs>`)
  if (moving)
    add(`<style>
    @keyframes pass { to { transform:translateX(${width + 161}px) } }
    @keyframes blink { 50% { opacity:.24 } }
    @keyframes ripple { 50% { transform:translateX(3px);opacity:.65 } }
    @media (prefers-reduced-motion:no-preference) {
      .express{animation:pass ${mobile ? 15 : 21}s linear infinite;animation-delay:-8s}
      .glints{animation:blink 3.2s steps(5) infinite}
      .reflections{animation:ripple 4.5s steps(3) infinite}
    }
  </style>`)
  add('<g clip-path="url(#edge)">')
  box(0, 0, width, shore, 'url(#sky)')
  box(0, 0, mobile ? 230 : 292, shore, 'url(#shade)')
  add(`<circle cx="${moon}" cy="41" r="89" fill="url(#haze)"/>`)
  add('<g shape-rendering="crispEdges">')
  for (let i = 0; i < width * 0.8; i++) {
    const x = pick(width),
      y = pick(98)
    if (x < 197 && y < 91) continue
    tile(x, y, 1, 1, ['#a9b4ff', '#6069a1', '#e3c9fe', '#4f5996'][pick(4)])
  }
  paint()
  add('<g class="glints">')
  for (const [x, y] of [
    [201, 16],
    [243, 37],
    [moon - 42, 25],
    [width - 26, 14],
    [width - 78, 32],
    [349, 25],
  ]) {
    path(`M${x} ${y}h1v3h3v1h-3v3h-1v-3h-3v-1h3Z`, '#fff8d9')
  }
  add('</g>')
  // A stepped moon and thin horizontal clouds over the bay.
  for (let i = -18; i <= 18; i++) {
    const w = Math.round(Math.sqrt(18.4 ** 2 - i * i))
    tile(moon - w, 41 + i, w * 2, 1, i > 10 ? '#ffe4bd' : '#fff5d5')
  }
  paint()
  for (const [dx, y, w] of [
    [-14, 40, 4],
    [-11, 38, 2],
    [6, 29, 3],
    [-5, 53, 6],
  ]) {
    box(moon + dx, y, w, 2, '#ffe3ba')
  }
  for (let i = 0; i < 20; i++) {
    const x = 178 + pick(width - 178),
      y = 46 + pick(49)
    const w = 9 + pick(33)
    tile(x, y, w, 1, y < 62 ? '#b873c0' : '#efa0b8')
    tile(x + 9, y - 2, 4 + pick(14), 2, '#a46abc')
  }
  paint()
  for (const [x, y, w] of [
    [moon - 42, 46, 36],
    [moon + 3, 53, 43],
    [moon + 21, 50, 13],
  ]) {
    box(x, y, w, 1, '#ffd4cc')
  }
  for (let i = 0; i < 2; i++) {
    const x = mobile ? 193 + 12 * i : 229 + i * 89
    for (let j = 0; j < 10; j++) tile(x + 4 * j, 29 + 7 * i - j, 4, 1, j < 4 ? '#76c6ff' : '#474f94')
    tile(x - 1, 28 + 7 * i, 3, 2, '#dcfffe')
  }
  paint()
  // Distant blocks at the horizon give the waterfront depth.
  for (let layer = 0; layer < 2; layer++) {
    for (let x = -3; x < width; ) {
      const w = 4 + pick(11)
      const y = Math.max(x < 188 ? (mobile ? 98 : 95) : 55, rail - 24 - pick(43) + layer * 13)
      box(x, y, w, rail - y, layer ? '#362b63' : '#62427f')
      box(x, y, w, 1, layer ? '#905699' : '#bc79af')
      if (pick(2)) box(x + 3, y - 6, 1, 6, '#ac79c0')
      for (let row = y + 4; row < rail; row += 4)
        if (pick(3)) tile(x + 2, row, w - 3, 1, layer ? '#714888' : '#9863a1')
      x += w + pick(3)
    }
    paint()
  }

  function tower(x, w, h, index, spire) {
    const y = rail - h
    const accent = colors[index % colors.length]
    const depth = Math.ceil(w * 0.21)
    const face = w - depth
    box(x, y, w, h, ['#14193f', '#151737', '#202455', '#281b4e'][index % 4])
    box(x + face, y, depth, h, '#0b112f')
    box(x, y, 1, h, accent)
    box(x, y, w, 1, '#bc81dc')
    if (spire) {
      for (let k = 0; k < 3; k++) {
        box(x + 2 + 2 * k, y - 6 * (k + 1), w - 4 - k * 4, 6, '#192051')
        box(x + 2 + 2 * k, y - 6 * (k + 1), w - 4 - k * 4, 2, accent)
      }
      const cx = x + Math.floor(w / 2)
      box(cx, y - 35, 1, 18, '#97b4fe')
      box(cx - 2, y - 24, 5, 6, '#4c518c')
      box(cx - 1, y - 35, 3, 3, '#ff729c')
      add('<g class="glints">')
      box(cx, y - 37, 1, 7, '#ffe6bc')
      box(cx - 3, y - 34, 7, 1, '#ffe6bc')
      add('</g>')
    } else {
      if (index % 2) box(x + 2, y - 4, Math.floor(w * 0.55), 4, '#252252')
      if (index % 3) box(x + w - 4, y - 7, 1, 7, '#4e4287')
    }
    if (index % 5 === 2 && (x > 188 || y > 100)) {
      // Projecting rooftop nameplate and steel supports.
      const glow = index % 2 ? '#98fdff' : '#ff97d7'
      box(x + 3, y - 6, 2, 6, '#0c1335')
      box(x + w - 6, y - 6, 2, 6, '#0c1335')
      box(x, y - 15, w, 12, '#101033')
      box(x + 1, y - 14, w - 2, 10, accent)
      box(x + 2, y - 13, w - 4, 8, '#341755')
      const m = x + Math.floor(w / 2)
      if (index % 2) {
        path(`M${m - 3} ${y - 12}l-3 3 3 3h2l-3-3 3-3ZM${m + 3} ${y - 12}l3 3-3 3h-2l3-3-3-3Z`, glow)
        path(`M${m} ${y - 12}h1l-1 6h-1Z`, glow)
      } else {
        path(`M${m - 4} ${y - 11}h3v1h2v-1h3v3l-4 3-4-3Z`, glow)
      }
    } else if (index % 4 === 2 && !spire) {
      box(x + 3, y - 8, w - 6, 8, '#261749')
      box(x + 3, y - 7, w - 6, 2, accent)
      box(x + 6, y - 11, w - 12, 3, '#412759')
    }
    if (index % 3 === 1 || spire) box(x + face + 1, y + 2, 2, h - 5, accent)
    if (index % 3 === 2) box(x + 1, y + 2, face - 1, 2, accent)
    if (index % 4 === 0) {
      for (let py = y + 3; py < rail - 2; py += 5) box(x + face + 1, py, depth - 2, 2, '#464985')
    }
    for (let yy = y + 6; yy < rail - 2; yy += 5) {
      if (spire || index % 3 === 0) tile(x + 1, yy - 1, face - 1, 4, '#0d1333')
      for (let xx = x + 3; xx < x + face - 2; xx += 4) {
        const light = pick(10)
        const bright = (index + yy) % 4 === 0
        const tint = bright ? accent : light < 5 ? '#21285a' : light < 8 ? '#47478d' : '#b281de'
        tile(xx, yy, index % 4 === 0 && bright ? 3 : 2, 2, tint)
        // Keep counted windows above the roof of the passing train.
        const order = rnd()
        if (yy + 2 <= rail - 8) windows.push({ x: xx, y: yy, order })
      }
    }
    paint()
  }

  const skyline = mobile
    ? [30, 43, 33, 52, 36, 48, 52, 33, 67, 103, 56, 90, 39, 81, 44]
    : [33, 39, 22, 38, 32, 46, 29, 35, 50, 52, 79, 45, 87, 51, 70, 58, 93, 49, 65, 46, 34, 64, 77, 42, 55]
  const gap = mobile ? 51 : 62
  const step = (width - gap) / skyline.length
  for (const [i, h] of skyline.entries()) {
    const offset = i >= (mobile ? 13 : 21) ? gap : 0
    const x = Math.round(step * i) + offset
    const w = Math.round(step * (i + 1)) + offset - x - 1
    tower(x, w, h, i, h === (mobile ? 103 : 93))
  }

  // Only amber window panes encode data. A busy year groups contributions
  // in powers of ten, and the legend always states the unit.
  let unit = 1
  while (count / unit > windows.length) unit *= 10
  const lit = windows.sort((a, b) => a.order - b.order).slice(0, Math.floor(count / unit))
  path(lit.map(({ x, y }) => pixel(x - 1, y, 4, 2)).join(''), '#975554')
  add(`<path id="gold-windows" fill="#ffe08a" d="${lit.map(({ x, y }) => pixel(x, y, 2, 2)).join('')}"/>`)

  // A neon observation wheel occupies its own gap between buildings.
  const r = mobile ? 20 : 26,
    cy = rail - r - 8
  const spokes = []
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    const x = wheel + Math.round(Math.cos(a) * r),
      y = cy + Math.round(Math.sin(a) * r)
    spokes.push(`M${wheel} ${cy}L${x} ${y}`)
    tile(x - 2, y - 1, 5, 4, '#211745')
    tile(x - 1, y, 3, 2, i % 2 ? '#ffb9eb' : '#62f0ff')
  }
  add(`<path d="${spokes.join('')}" stroke="#cb88df" fill="none"/>
    <circle cx="${wheel}" cy="${cy}" r="${r - 2}" fill="none" stroke="#885fd7"/>
    <circle cx="${wheel}" cy="${cy}" r="${r}" fill="none" stroke="#ff9ac9" stroke-width="2"/>`)
  paint()
  path(`M${wheel - 12} ${rail}l11 -${r + 8}h3l11 ${r + 8}h-4l-9 -${r + 1}l-8 ${r + 1}Z`, '#1c1640')
  box(wheel - 3, cy - 3, 7, 7, '#6537a9')
  box(wheel - 2, cy - 2, 5, 5, '#ffeeff')

  // Elevated metro, piers and reflected signs.
  box(0, rail, width, 9, '#090e27')
  box(0, rail, width, 1, '#ffa8d2')
  box(0, rail + 3, width, 1, '#394681')
  box(0, shore, width, 38, 'url(#water)')
  for (let x = 0; x < width; x += 28) {
    const ink = colors[pick(colors.length)]
    for (let j = 0; j < 16; j++) {
      const y = pick(37)
      tile(x + pick(14) - 6, shore + y, 2 + pick(14), 1, y < 8 ? ink : pick(5) ? '#473f7f' : '#8b6ba7')
    }
  }
  paint()
  add('<g class="reflections">')
  for (let i = 0; i < 58; i++) {
    const y = pick(33)
    tile(
      moon - 8 - Math.floor(y / 2) + pick(y + 12),
      shore + y,
      2 + pick(14),
      1,
      y < 9 ? '#ffd7bb' : '#e488af',
    )
  }
  paint()
  add('</g>')
  for (let x = 14; x < width; x += 79) {
    box(x, shore - 3, 21, 5, '#141333')
    box(x + 4, shore, 12, 5, '#0c102b')
    box(x + 4, shore, 2, 5, '#624d86')
    box(x + 14, rail + 1, 3, 2, '#7ef9ff')
    box(x + 1, shore + 7, 16, 1, '#121331')
  }
  for (let i = 0; i < width; i += 9) box(i, rail + 5, 2, 1, '#64d6f9')
  const trainX = moving ? -160 : Math.floor(width * 0.35)
  add(`<g transform="translate(${trainX} ${rail - 8})"><g class="express">`)
  for (let i = 0; i < 5; i++) {
    const x = i * 31
    box(x, 0, 30, 7, '#bbb6ff')
    box(x, 1, 30, 4, '#182657')
    box(x, 5, 30, 1, '#f250a9')
    for (let j = 1; j < 28; j += 5) box(x + j, 2, 4, 2, '#87e8ff')
  }
  path('M154 0h2v2h2v2h2v3h-6Z', '#dddfff')
  box(158, 5, 4, 1, '#fff9e8')
  add('</g></g>')

  // The rooftop cat matches the silhouette in the profile banner.
  const ledge = height - 15
  box(0, ledge, 91, 15, '#060b22')
  box(0, ledge, 91, 2, '#69618c')
  box(0, ledge + 2, 86, 1, '#35365e')
  box(0, ledge + 9, 76, 1, '#181e3c')
  add(`<g transform="translate(41 ${ledge - 29})">`)
  const cat = 'M2 0l5 4h6l5-4v10l-3 4h-1l3 6v9H3v-9l3-6H5l-3-4Z'
  add(`<path d="${cat}" stroke="#e094bc" fill="#0b0b25"/>`)
  path('M4 19h5v2h2v4h2v4H4Z', '#181836')
  path('M15 27h8v-2h4v-6h3v7h-2v2h-3v2H15Z', '#080e27')
  box(6, 14, 8, 1, '#54ead6')
  box(3, 3, 2, 2, '#c481a6')
  box(15, 3, 2, 2, '#c481a6')
  add('</g>')
  // Open laptop on the ledge.
  box(11, ledge - 15, 23, 15, '#050c24')
  box(12, ledge - 14, 21, 13, '#364b83')
  box(13, ledge - 13, 19, 11, '#091734')
  for (const [i, w] of [9, 12, 6, 10].entries())
    box(15 + (i % 2) * 2, ledge - 12 + i * 2, w, 1, i % 2 ? '#fba5f9' : '#46e7e2')
  box(8, ledge - 1, 29, 1, '#7d89d4')
  add('</g>')

  const ratio = unit === 1 ? '1 window = 1 contribution' : `1 window = ${unit} contributions`
  const left = mobile ? 14 : 19
  const scale = mobile ? 0.86 : 1
  add(`<g font-family="Consolas,monospace" transform="translate(${left} 14) scale(${scale})">
    <path fill="#63f5d4" d="M0 3h3V0h2v3h3v2H5v3H3V5H0Z"/>
    <text x="14" y="8" font-size="10" font-weight="bold" letter-spacing="1.25" fill="#74f7dc">GITHUB ACTIVITY</text>
    <text x="0" y="52" fill="#c0ccea" font-size="10">${span.replaceAll('-', '.')}</text>
    <rect x="0" y="60" width="7" height="7" fill="#ffe08a"/>
    <text x="13" y="67" fill="#e2eaff" font-size="10">${ratio}</text>
  </g>`)
  const text = `${count} contributions`
  const cell = Math.min(2.2, (mobile ? 164 : 205) / (wordWidth(text) + 6))
  const name = lettering(text)
  add(`<g transform="translate(${left} ${14 + 17 * scale}) scale(${cell})">
    <path d="${name}" fill="#5c549b" transform="translate(0 1)"/>
    <path d="${name}" fill="#faf9ff" stroke="#faf9ff" stroke-width=".12"/>
  </g>
  </g><path d="${outline}" fill="none" stroke="#34436d" stroke-width="1.5"/>`)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 2}" height="${height * 2}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">
<title id="title">${title}</title>
<desc id="desc">A pixel city at night. Each gold window represents ${unit} GitHub contribution${unit === 1 ? '' : 's'}.</desc>
${scene.join('\n')}
</svg>\n`
}

function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function pixel(x, y, w, h) {
  return `M${x} ${y}h${w}v${h}h-${w}Z`
}

// The title is drawn on the same grid as the project cards.
const glyphs = {
  0: '0e11131519110e',
  1: '040c040404040e',
  2: '0e11010204081f',
  3: '1e01010e01011e',
  4: '02060a121f0202',
  5: '1f10101e01011e',
  6: '0e10101e11110e',
  7: '1f010204080808',
  8: '0e11110e11110e',
  9: '0e11110f01010e',
  ' ': '00000000000000',
  c: '00000f1010100f',
  o: '00000e1111110e',
  n: '00001e11111111',
  t: '08081c08080906',
  r: '00001619101010',
  i: '04000404040404',
  b: '10101e1111111e',
  u: '0000111111110f',
  s: '00000f100e011e',
}
const advance = (ch) => (ch === 'i' ? 3 : ch === ' ' ? 4 : 6)
const wordWidth = (s) => [...s].reduce((w, ch) => w + advance(ch), 0)
function lettering(s) {
  let x = 0
  const parts = []
  for (const ch of s) {
    const rows = glyphs[ch].match(/../g)
    for (let j = 0; j < 7; j++) {
      const row = parseInt(rows[j], 16)
      for (let i = 0; i < 5; i++) {
        if (!(row & (16 >> i))) continue
        parts.push(pixel(x + i - (ch === 'i' ? 2 : 0), j, 1, 1))
      }
    }
    x += advance(ch)
  }
  return parts.join('')
}
