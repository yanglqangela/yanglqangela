import { icon } from './icons.js'
import { tr } from './model.js'

// The SVG layer uses the same nodes, links, hit targets and evidence as WebGL.
function flat(host, position) {
  let graph,
    z = 1,
    width,
    height,
    box
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('aria-hidden', 'true')
  host.replaceChildren(svg)
  function render() {
    const s = Math.min(width / box[0], height / box[1]) * z
    const points = graph.nodes.map((n) => ({
      n,
      x: width / 2 + n.anchor[0] * s,
      y: height / 2 - n.anchor[1] * s,
      r: n.radius * s,
      z: 1000 - n.anchor[2],
    }))
    const lookup = new Map(points.map((p) => [p.n.id, p]))
    const get = (v) => lookup.get(v.id || v)
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height)
    svg.innerHTML = graph.links
      .map((e) => {
        const a = get(e.source),
          b = get(e.target)
        return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${e.hot ? e.color : '#54638e'}" stroke-opacity="${e.hot ? 0.8 : 0.58}" stroke-width="${e.hot ? 1.6 : 1}" />`
      })
      .join('')
    position(points)
  }
  return {
    update(next, w, h, bounds) {
      graph = next
      width = w
      height = h
      box = bounds
      z = 1
      render()
    },
    reset() {
      z = 1
      render()
    },
    zoom(by) {
      z = Math.max(0.7, Math.min(1.7, z * by))
      render()
    },
    rotate() {},
    visible() {},
  }
}
export function makeView(select, onMode) {
  const host = document.querySelector('#space'),
    labels = document.querySelector('#labels')
  const small = () => host.clientWidth < 610
  let engine,
    graph,
    language,
    ready = false,
    buttons = new Map()
  function position(points) {
    const bounds = [],
      width = labels.clientWidth,
      height = labels.clientHeight
    for (const { n, x, y, r, z } of points.sort(
      (a, b) => Number(b.n.focus) - Number(a.n.focus) || Number(a.n.dot) - Number(b.n.dot) || a.z - b.z,
    )) {
      const el = buttons.get(n.id)
      if (!el) continue
      const radius = Math.min(55, Math.max(n.dot ? 4 : small() ? 10 : 14, r))
      const px = Math.round(x),
        py = Math.round(y)
      const coords = `${px} ${py} ${Math.round(radius)}`
      if (el.dataset.last !== coords) {
        el.dataset.last = coords
        el.style.transform = `translate3d(${px}px,${py}px,0)`
        el.style.setProperty('--r', Math.round(radius) + 'px')
      }
      const order = n.focus ? '9999' : String(Math.max(1, Math.round(8000 - z)))
      if (el.style.zIndex !== order) el.style.zIndex = order
      const text = el.lastElementChild
      const hw = el.labelHalf
      const tx = Math.min(Math.max(hw + 3, x), width - hw - 3)
      const ty = y + radius + 6
      const hit = bounds.some((b) => Math.abs(tx - b.x) < hw + b.hw + 3 && Math.abs(ty - b.y) < 19)
      const hide = x < 0 || y < 0 || x > width || y > height || z < 0
      if (el.hidden !== hide) el.hidden = hide
      const limit = !n.focus && (hit || ty > height - 9)
      if (text.hidden !== limit) text.hidden = limit
      const dx = Math.round(tx - x)
      if (el.shift !== dx) {
        text.style.marginLeft = dx + 'px'
        el.shift = dx
      }
      if (!limit && !hide) bounds.push({ x: tx, y: ty, hw })
    }
  }
  function draw() {
    if (!graph) return
    const compact = small()
    const nodes = graph.nodes
    labels.replaceChildren()
    buttons = new Map()
    const frag = document.createDocumentFragment()
    for (const n of nodes) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className =
        'node ' +
        (n.dot ? 'dot ' : '') +
        (n.focus ? 'focus ' : '') +
        (n.active ? 'active ' : '') +
        (n.kind === 'oss' ? 'repo' : '')
      button.style.setProperty('--ink', n.color)
      button.setAttribute('aria-label', tr(n.title, language))
      button.setAttribute('aria-pressed', String(n.focus))
      button.innerHTML = `<span class="core">${n.dot ? '' : icon(n.icon || (n.kind === 'oss' ? 'git' : 'code'))}</span><strong></strong>`
      button.lastElementChild.textContent = tr(n.title, language)
      button.onclick = () => select(n.id)
      frag.appendChild(button)
      buttons.set(n.id, button)
    }
    labels.append(frag)
    for (const el of buttons.values()) el.labelHalf = el.lastElementChild.offsetWidth / 2
    host.parentElement.classList.toggle('flat', !ready)
    const w = host.clientWidth,
      h = host.clientHeight
    if (w && h) engine.update(graph, w, h, compact ? [418, 600] : [965, 660])
  }
  function fallback() {
    ready = false
    engine?.dispose?.()
    engine = flat(host, position)
    onMode(false)
    draw()
  }
  engine = flat(host, position)
  async function start() {
    const test = document.createElement('canvas')
    const gl = test.getContext('webgl2')
    if (!gl) {
      fallback()
      return
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    try {
      const { scene } = await import('./scene.js')
      host.replaceChildren()
      engine = scene(host, select, position)
      ready = true
      host.querySelector('canvas').addEventListener('webglcontextlost', fallback, { once: true })
      onMode(true)
      draw()
    } catch (err) {
      console.warn('Static graph enabled.', err)
      fallback()
    }
  }
  document.addEventListener('visibilitychange', () => engine.visible(!document.hidden))
  return {
    start,
    small,
    reset: () => engine.reset(),
    zoom: (n) => engine.zoom(n),
    rotate: (on) => engine.rotate(on),
    update(next, lang) {
      graph = next
      language = lang
      for (const n of next.nodes) {
        n.dot = n.kind === 'tech' && !n.big
        n.radius = n.dot ? 7.3 : n.focus ? 34 : n.kind === 'hub' ? 32 : 24
        if (small()) n.radius *= 0.75
      }
      draw()
    },
  }
}
