import { icon } from './icons.js'
import { sprite } from './pixels.js'
import { tr } from './model.js'
import { captions, frameFor } from './layout.js'
import { planetPixels } from './planets.js'

function staticPlanet(node) {
  const { side, radius, paint } = planetPixels(node)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  canvas.style.width = `calc(${side / radius} * var(--r))`
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(side, side)
  image.data.set(paint())
  // Static artwork has no depth buffer. All covered pixels are opaque.
  for (let i = 3; i < image.data.length; i += 4) if (image.data[i]) image.data[i] = 255
  ctx.putImageData(image, 0, 0)
  return canvas
}

// SVG follows the same home projection and selection model, even if the
// WebGL context is lost after the simulation has resolved its link endpoints.
function flat(host, position) {
  let graph,
    zoom = 1,
    frame
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('aria-hidden', 'true')
  host.replaceChildren(svg)
  function render() {
    const { w, h, scale, offset } = frame
    const points = graph.nodes.map((n) => {
      const [x, y, z] = n.anchor
      const s = (scale * zoom * graph.eye) / (graph.eye - z)
      return { n, x: w / 2 + x * s, y: h / 2 + offset - y * s, r: n.radius * s, z: graph.eye - z }
    })
    const lookup = new Map(points.map((p) => [p.n.id, p]))
    const get = (v) => lookup.get(v.id || v)
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h)
    svg.innerHTML = graph.links
      .map((e) => {
        const a = get(e.source),
          b = get(e.target)
        const cx = (a.x + b.x) / 2 + (a.y - b.y) * 0.16,
          cy = (a.y + b.y) / 2 + (b.x - a.x) * 0.16
        return `<path d="M${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}" fill="none" stroke="${e.hot ? e.color : '#6288bc'}" stroke-opacity="${e.hot ? 0.86 : 0.54}" stroke-width="${e.hot ? 1.6 : 1}"/>`
      })
      .join('')
    position(points)
  }
  return {
    update(next, bounds) {
      graph = next
      frame = bounds
      zoom = 1
      render()
    },
    reset() {
      zoom = 1
      render()
    },
    zoom(by) {
      zoom = Math.max(0.7, Math.min(1.7, zoom * by))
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
    frame,
    ready = false,
    buttons = new Map()
  function position(points, view) {
    for (const p of points) {
      const el = buttons.get(p.n.id)
      if (!el) return
      p.hw = el.hw
      p.hh = el.hh
      p.hover ||= el === document.activeElement
    }
    for (const p of captions(points, frame, view)) {
      const { n, x, y, r, z, tx, ty } = p
      const el = buttons.get(n.id)
      const text = el.lastElementChild
      const hidden = !p.visible
      if (el.hidden !== hidden) el.hidden = hidden
      if (hidden) continue
      const limit = tx === undefined
      if (text.hidden !== limit) text.hidden = limit
      const px = Math.round(x),
        py = Math.round(y),
        radius = Math.round(r)
      const coords = `${px} ${py} ${radius}`
      if (el.dataset.last !== coords) {
        el.dataset.last = coords
        el.style.transform = `translate3d(${px}px,${py}px,0)`
        el.style.setProperty('--r', radius + 'px')
      }
      const order = p.hover ? '10000' : n.focus ? '9999' : String(Math.max(1, Math.round(8000 - z)))
      if (el.style.zIndex !== order) el.style.zIndex = order
      if (limit) continue
      const dx = Math.round(tx) - px,
        dy = Math.round(ty) - py
      if (dx !== el.dx || dy !== el.dy) {
        text.style.left = dx + 'px'
        text.style.top = dy + 'px'
        el.dx = dx
        el.dy = dy
      }
    }
  }
  function draw() {
    if (!graph) return
    labels.replaceChildren()
    buttons = new Map()
    const frag = document.createDocumentFragment()
    for (const n of graph.nodes) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = [
        'node',
        n.dot && 'dot',
        n.focus && 'focus',
        n.active && 'active',
        n.rings && 'ringed',
        n.kind === 'tech' && 'gem',
        n.group === 'lab' && 'lab',
      ]
        .filter(Boolean)
        .join(' ')
      button.style.setProperty('--ink', n.color)
      button.setAttribute(
        'aria-label',
        tr(n.title, language) + (n.privateSource ? tr('，私有源码|, private source', language) : ''),
      )
      button.dataset.id = n.id
      button.classList.toggle('private', Boolean(n.privateSource))
      button.setAttribute('aria-pressed', String(n.focus))
      const marker = n.kind === 'project' || n.kind === 'oss' ? sprite(n.id) : icon(n.icon || 'code', 14)
      button.innerHTML = `<span class="core"></span><strong>${n.dot ? '' : marker}${n.privateSource ? sprite('lock') : ''}</strong>`
      if (!ready && n.kind !== 'tech') button.firstElementChild.append(staticPlanet(n))
      const title = tr(n.title, language)
      button.lastElementChild.append(
        n.id === 'dohx' ? 'DOHX' : n.evidence && title.length > 19 ? title.slice(0, 17) + '…' : title,
      )
      button.onclick = () => select(n.id)
      frag.appendChild(button)
      buttons.set(n.id, button)
    }
    labels.append(frag)
    for (const el of buttons.values()) {
      el.hw = el.lastElementChild.offsetWidth / 2
      el.hh = el.lastElementChild.offsetHeight / 2
    }
    host.parentElement.classList.toggle('flat', !ready)
    const w = host.clientWidth,
      h = host.clientHeight
    const css = getComputedStyle(host)
    if (w && h) {
      frame = frameFor(
        graph,
        w,
        h,
        parseInt(css.getPropertyValue('--top')),
        parseInt(css.getPropertyValue('--bottom')),
      )
      engine.update(graph, frame)
    }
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
    if (!gl) return fallback()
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
      draw()
    },
  }
}
