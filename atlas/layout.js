import { ringExtent } from './planets.js'

// Store an art-directed first view, then unproject it onto planes at different
// distances. OrbitControls moves around those world positions, including on mobile.
export function arrange(nodes, compact, mode, group) {
  const eye = compact ? 606 : 840
  const bounds = compact ? [432, 600] : [974, 666]
  const overview = mode === 'map' && group === 'all'
  const focus = nodes.find((n) => n.focus)
  for (const n of nodes) {
    const [x, y, z] = n.anchor
    const scale = (eye - z) / eye
    n.anchor = [x * scale, y * scale, z]
    ;[n.x, n.y, n.z] = n.anchor
    n.dot = n.kind === 'tech' && !n.big
    // Keep the overview steady as visitors inspect projects around DOHX.
    n.central = overview && n.id === 'dohx'
    const main = n.central || (n.focus && mode === 'stack')
    const size = n.dot
      ? 8.6
      : main || n.kind === 'hub'
        ? 53
        : n.focus
          ? 39
          : n.kind === 'tech'
            ? 23
            : n.group === 'lab'
              ? 15
              : 30
    // Keep small, remote objects legible while retaining perspective foreshortening.
    n.radius = size * Math.sqrt(scale) * (compact ? 0.73 : 1)
    n.rings = n.central || (!overview && n.focus && n.kind !== 'tech') || n.kind === 'hub'
  }
  return { eye, bounds, key: [mode, group, compact, mode === 'stack' ? focus.id : ''].join('/') }
}

export function frameFor(graph, w, h, top, bottom) {
  const [bw, bh] = graph.bounds
  const height = h - top - bottom
  const scale = Math.min(w / bw, height / bh)
  return { w, h, top, bottom, scale, offset: (top - bottom) / 2 }
}

// Evaluate the *unzoomed* projection, so a manual zoom remains relative to
// "fit". The frame expands as an off-axis planet approaches the camera.
export function orbitFit({ nodes, eye }, frame, m) {
  const halfW = frame.w * 0.5,
    halfH = (frame.h - frame.top - frame.bottom) * 0.5
  let ratio = 1
  for (const {
    anchor: [x, y, z],
    radius,
    rings,
  } of nodes) {
    const depth = eye - x * m[2] - y * m[6] - z * m[10]
    const scale = (frame.scale * eye) / Math.max(1, depth)
    const r = radius * (rings ? 1.62 : 1.07)
    const dx = Math.abs(x * m[0] + y * m[4] + z * m[8])
    const dy = x * m[1] + y * m[5] + z * m[9]
    ratio = Math.max(
      ratio,
      ((dx + r) * scale) / (halfW - 4),
      ((Math.abs(dy) + r) * scale) / (halfH - (dy < 0 ? 22 : 4)),
    )
  }
  return 1 / Math.max(1, ratio * 0.89)
}

const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

// Separate projected silhouettes along the camera's right/up vectors. Never
// change depth to solve a collision. This keeps the parallax as the graph turns.
export function avoidOcclusion({ nodes, eye }, frame, m, zoom) {
  const halfW = frame.w / 2,
    halfH = (frame.h - frame.top - frame.bottom) / 2
  const discs = nodes.map((n) => {
    const [x, y, z] = n.anchor
    const depth = eye - m[2] * x - m[6] * y - m[10] * z
    const scale = (zoom * frame.scale * eye) / Math.max(1, depth)
    const u = (m[0] * x + m[4] * y + m[8] * z) * scale
    const v = (m[1] * x + m[5] * y + m[9] * z) * scale
    const r = n.radius * scale
    return { n, u, v, x: u, y: v, r, scale, weight: n.central ? 0 : n.focus ? 0.18 : n.dot ? 1.45 : 1 }
  })
  for (let pass = 0; pass < 10; pass++) {
    let moved = false
    for (let i = 0; i < discs.length; i++) {
      const a = discs[i]
      for (let j = 0; j < i; j++) {
        const b = discs[j]
        const dx = b.x - a.x,
          dy = b.y - a.y
        const gap =
          a.r +
          b.r +
          Math.min(18, halfW * 0.046) +
          (a.n.rings ? a.r * 0.38 : 0) +
          (b.n.rings ? b.r * 0.38 : 0)
        const d = Math.hypot(dx, dy)
        if (d >= gap - 0.06) continue
        const shift = (gap - d) / (a.weight + b.weight)
        const x = d ? dx / d : 1,
          y = d ? dy / d : 0
        a.x -= x * shift * a.weight
        a.y -= y * shift * a.weight
        b.x += x * shift * b.weight
        b.y += y * shift * b.weight
        moved = true
      }
    }
    for (const d of discs) {
      const limit = halfW - d.r * (d.n.rings ? 1.98 : 1.13) - Math.min(19, halfW * 0.06)
      const x = clamp(d.x, -limit, limit)
      const y = clamp(d.y, -halfH + d.r * 1.1 + 28, halfH - d.r * 1.1 - 16)
      if (d.x !== x || d.y !== y) moved = true
      d.x = x
      d.y = y
    }
    if (!moved) break
  }
  for (const { n, x, y, u, v, scale } of discs) {
    const dx = (x - u) / scale,
      dy = (y - v) / scale
    n.target = n.anchor.map((coord, i) => coord + m[i * 4] * dx + m[i * 4 + 1] * dy)
  }
}

// Work in screen pixels for typography. Reserve space for all visible bodies
// first, then place names in priority order without drawing on another planet.
export function captions(points, frame, view) {
  const { w, h, top, bottom } = frame
  const [ringX, ringY] = ringExtent(view)
  const seen = []
  for (const p of points.sort((a, b) => a.z - b.z)) {
    p.visible = p.z > 0 && p.x + p.r > 0 && p.y + p.r > top - 5 && p.x - p.r < w && p.y - p.r < h - bottom + 5
    p.covered = seen.some((q) => Math.hypot(q.x - p.x, q.y - p.y) + p.r * 0.45 < q.r)
    if (p.visible && !p.covered) seen.push(p)
  }
  const score = (p) =>
    (p.hover ? 16 : 0) +
    (p.n.focus ? 8 : 0) +
    (p.n.dot ? 0 : p.n.group === 'lab' ? 1 : 4) +
    (p.n.active ? 2 : 0)
  const placed = []
  const ordered = points
    .filter((p) => p.visible && (!p.covered || p.n.focus || p.hover))
    .sort((a, b) => score(b) - score(a) || a.z - b.z)
  for (const p of ordered) {
    const { x, y, r, hw, hh, n } = p
    const pad = r + (n.rings ? Math.max(6, r * 0.24) : n.dot ? 1 : Math.max(4, r * 0.14))
    const padX = n.rings ? Math.max(pad, r * ringX + 4) : pad
    const padY = n.rings ? Math.max(pad, r * ringY + 4) : pad
    const cx = clamp(x, hw + 4, w - hw - 4)
    const cy = clamp(y, top + hh - 2, h - bottom - hh + 4)
    const slots = [
      [cx, y + padY + hh],
      [cx, y - padY - hh],
      [x + padX + hw, cy],
      [x - padX - hw, cy],
    ]
    // A small planet can sit between longer labels on narrow screens.
    // Try aligning the caption's left or right edge with its planet too.
    if (n.group === 'lab') {
      for (const side of [-1, 1]) {
        const dx = side * Math.max(0, hw - r)
        for (const dy of [1, -1]) slots.push([cx + dx, y + dy * (padY + hh)])
      }
    }
    const valid = ([a, b]) =>
      a - hw >= 1 &&
      a + hw <= w - 1 &&
      b - hh >= top - 5 &&
      b + hh <= h - bottom + 5 &&
      !placed.some((q) => Math.abs(a - q.tx) < hw + q.hw + 2 && Math.abs(b - q.ty) < hh + q.hh + 2) &&
      !seen.some((q) => {
        if (q === p) return false
        const dx = Math.max(0, Math.abs(a - q.x) - hw)
        const dy = Math.max(0, Math.abs(b - q.y) - hh)
        return Math.hypot(dx, dy) < q.r + 2 || (q.n.rings && dx < q.r * ringX + 2 && dy < q.r * ringY + 2)
      })
    let slot = slots.find(valid)
    if (!slot && (p.hover || n.focus)) slot = [cx, clamp(slots[0][1], top + hh, h - bottom - hh)]
    if (!slot) continue
    ;[p.tx, p.ty] = slot
    placed.push(p)
  }
  return points
}
