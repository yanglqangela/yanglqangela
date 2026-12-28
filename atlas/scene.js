import ForceGraph3D from '3d-force-graph'
import { avoidOcclusion, orbitFit } from './layout.js'
import { world } from './worlds.js'
import { connect, route, stars } from './orbits.js'

// The spring also hands the central slot to a newly selected project.
// Bounds calculations use the stable anchors so dragging won't move the camera.
function spring() {
  let nodes = []
  function force(alpha) {
    for (const n of nodes) {
      const [x, y, z] = n.target ?? n.anchor
      n.vx += (x - n.x) * 0.074 * alpha
      n.vy += (y - n.y) * 0.074 * alpha
      n.vz += (z - n.z) * 0.074 * alpha
    }
  }
  force.initialize = (items) => {
    nodes = items
  }
  return force
}

export function scene(host, select, position) {
  const time = { value: 0 }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let data,
    frame,
    raf,
    sky,
    hover,
    arrival,
    visible = true
  const g = new ForceGraph3D(host, {
    controlType: 'orbit',
    rendererConfig: { alpha: true, antialias: true, powerPreference: 'low-power' },
  })
    .backgroundColor('rgba(0,0,0,0)')
    .showNavInfo(false)
    .nodeLabel(() => null)
    .linkLabel(() => null)
    .nodeThreeObject((n) => world(n, time))
    .linkThreeObject((e) => route(e, time))
    .linkPositionUpdate(connect)
    .onNodeClick((n) => select(n.id))
    .onNodeHover((n) => {
      hover = n?.id
      host.style.cursor = n ? 'pointer' : 'grab'
    })
    .onNodeDragEnd((n) => {
      n.fx = n.fy = n.fz = null
    })
    // Keep the small layout live for camera-dependent collision targets.
    // Pausing the scene on a hidden tab also suspends physics.
    .cooldownTime(Infinity)
    .d3AlphaDecay(0)
    .d3VelocityDecay(0.41)
  g.d3Force('center', null)
  g.d3Force('charge').strength(-20)
  g.d3Force('link').strength(0.001).distance(180)
  g.d3Force('anchors', spring())
  const cam = g.camera(),
    control = g.controls()
  cam.far = 12000
  control.enablePan = false
  control.enableDamping = true
  control.dampingFactor = 0.15
  control.autoRotateSpeed = 0.54
  control.rotateSpeed = 0.55
  control.minPolarAngle = 0.15
  control.maxPolarAngle = Math.PI - 0.15

  function fit() {
    if (!frame) return
    cam.updateMatrixWorld()
    const zoom = orbitFit(data, frame, cam.matrixWorldInverse.elements)
    if (Math.abs(cam.zoom - zoom) > 0.0001) {
      cam.zoom = zoom
      cam.updateProjectionMatrix()
    }
    avoidOcclusion(data, frame, cam.matrixWorldInverse.elements, zoom)
  }
  control.addEventListener('change', fit)
  control.addEventListener('start', () => {
    arrival = null
  })
  function home(progress = 0) {
    // A short, interruptible approach reveals depth on the first visit.
    const yaw = -0.28 * progress + 0.00001
    cam.position.setFromSphericalCoords(data.eye, Math.PI * 0.5 - 0.14 * progress, yaw)
    cam.up.set(0, 1, 0)
    control.target.set(0, 0, 0)
    cam.lookAt(0, 0, 0)
    control.update()
    fit()
  }
  function reset() {
    arrival = null
    control.enableDamping = false
    control.update()
    control.enableDamping = true
    home()
  }
  function render(now) {
    if (!visible) return
    if (!reduced.matches) time.value = now / 1000
    if (data) {
      if (arrival !== null) {
        const p = reduced.matches ? 0 : Math.max(0, 1 - (now - arrival) / 2200)
        home(p * p * p)
        if (!p) arrival = null
      }
      const m = cam.matrixWorldInverse.elements
      const focal = cam.zoom * data.eye * frame.scale
      position(
        data.nodes.map((n) => {
          const { x, y } = g.graph2ScreenCoords(n.x, n.y, n.z)
          const z = -(m[2] * n.x + m[6] * n.y + m[10] * n.z + m[14])
          return { n, x, y, z, r: (n.radius * focal) / Math.max(z, 1), hover: n.id === hover }
        }),
        m,
      )
    }
    raf = requestAnimationFrame(render)
  }
  function clearSky() {
    if (!sky) return
    g.scene().remove(sky)
    sky.geometry.dispose()
    sky.material.dispose()
  }
  const api = {
    update(next, bounds) {
      frame = bounds
      const { w, h, scale, offset } = bounds
      const first = !data
      const changed = first || data.key !== next.key
      if (!changed && !reduced.matches) {
        const prev = new Map(data.nodes.map((n) => [n.id, n]))
        for (const n of next.nodes) {
          const old = prev.get(n.id)
          if (old) {
            n.x = old.x
            n.y = old.y
            n.z = old.z
          }
        }
      }
      if (!sky || data.eye !== next.eye) {
        clearSky()
        sky = stars(next.eye, g.renderer().getPixelRatio())
        g.scene().add(sky)
      }
      data = next
      g.width(w).height(h)
      cam.fov = (2 * Math.atan(h / (2 * scale * data.eye)) * 180) / Math.PI
      cam.setViewOffset(w, h, 0, -offset, w, h)
      cam.updateProjectionMatrix()
      control.minDistance = data.eye * 0.64
      control.maxDistance = data.eye * 1.75
      g.graphData(next)
      if (changed) reset()
      if (first && !reduced.matches) {
        arrival = performance.now()
        home(1)
      }
      fit()
    },
    zoom(by) {
      arrival = null
      cam.position.setLength(
        Math.max(control.minDistance, Math.min(control.maxDistance, cam.position.length() / by)),
      )
      control.update()
    },
    rotate(on) {
      if (on) arrival = null
      control.autoRotate = on
    },
    reset,
    visible(on) {
      if (on === visible) return
      visible = on
      if (on) {
        g.resumeAnimation()
        render(performance.now())
      } else {
        cancelAnimationFrame(raf)
        g.pauseAnimation()
      }
    },
    dispose() {
      visible = false
      cancelAnimationFrame(raf)
      control.removeEventListener('change', fit)
      clearSky()
      g._destructor()
    },
  }
  render(performance.now())
  return api
}
