import ForceGraph3D from '3d-force-graph'
import { Mesh, SphereGeometry, ShaderMaterial, Color } from 'three'

// Anchor forces preserve the curated composition while allowing nodes to be dragged.
function spring() {
  let nodes = []
  function force(alpha) {
    for (const n of nodes) {
      const [x, y, z] = n.anchor
      n.vx += (x - n.x) * 0.32 * alpha
      n.vy += (y - n.y) * 0.32 * alpha
      n.vz += (z - n.z) * 0.32 * alpha
    }
  }
  force.initialize = (items) => {
    nodes = items
  }
  return force
}

function sphere(node) {
  const mesh = new Mesh(
    new SphereGeometry(node.radius, 32, 20),
    new ShaderMaterial({
      uniforms: { tint: { value: new Color(node.color) }, minor: { value: node.dot ? 1 : 0 } },
      vertexShader: `varying vec3 norm;
    void main(){
      norm=normalMatrix*normal;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `uniform vec3 tint;
    uniform float minor;
    varying vec3 norm;
    void main(){
      vec3 n=normalize(norm);
      float rim=pow(1.-max(0.,n.z),2.);
      float side=max(0.,dot(n,normalize(vec3(-.65,.72,.14))));
      vec3 glass=vec3(.004,.01,.035)+tint*(.045+.2*side*side+rim*.9);
      vec3 jewel=tint*(.38+.66*side)+vec3(.45)*pow(side,12.);
      gl_FragColor=vec4(mix(glass,jewel,minor),1.);
      #include <colorspace_fragment>
    }`,
    }),
  )
  return mesh
}
export function scene(host, select, position) {
  const g = new ForceGraph3D(host, {
    controlType: 'orbit',
    rendererConfig: { alpha: true, antialias: true, powerPreference: 'low-power' },
  })
    .backgroundColor('rgba(0,0,0,0)')
    .showNavInfo(false)
    .nodeLabel(() => null)
    .nodeThreeObject(sphere)
    .linkOpacity(0.83)
    .linkColor((e) => (e.hot ? e.color : e.type === 'theme' ? '#625d96' : '#466494'))
    .linkWidth((e) => (e.hot ? 1.7 : 0.92))
    .linkCurvature((e) => (e.type === 'theme' ? 0.15 : 0.04))
    .linkDirectionalParticles((e) =>
      e.hot && e.type !== 'theme' && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0,
    )
    .linkDirectionalParticleWidth(3.7)
    .linkDirectionalParticleSpeed(0.003)
    .linkDirectionalParticleColor((e) => e.color)
    .onNodeClick((n) => select(n.id))
    .onNodeHover((n) => (host.style.cursor = n ? 'pointer' : 'grab'))
    .onNodeDragEnd((n) => {
      n.fx = null
      n.fy = null
      n.fz = null
    })
    .warmupTicks(15)
    .cooldownTicks(70)
    .d3AlphaDecay(0.055)
    .d3VelocityDecay(0.58)
  g.d3Force('center', null)
  g.d3Force('charge').strength(-45)
  g.d3Force('link').strength(0.009).distance(155)
  g.d3Force('anchors', spring())
  const cam = g.camera(),
    control = g.controls()
  cam.fov = 35
  cam.far = 20000
  cam.updateProjectionMatrix()
  control.enablePan = false
  control.enableDamping = true
  control.dampingFactor = 0.16
  control.autoRotateSpeed = 0.44
  control.rotateSpeed = 0.6
  control.minPolarAngle = 0.18
  control.maxPolarAngle = Math.PI - 0.18
  let data,
    distance = 1000,
    w = 0,
    h = 0,
    frame = 0,
    visible = true
  function reset() {
    control.target.set(0, 0, 0)
    cam.position.set(0.001, 0, distance)
    cam.up.set(0, 1, 0)
    cam.lookAt(0, 0, 0)
    control.update()
  }
  function render() {
    if (!visible) return
    if (data) {
      position(
        data.nodes.map((n) => {
          const { x, y } = g.graph2ScreenCoords(n.x, n.y, n.z)
          const basis = cam.matrixWorldInverse.elements
          const z = -(basis[2] * n.x + basis[6] * n.y + basis[10] * n.z + basis[14])
          const r = (n.radius * h) / (2 * Math.tan((cam.fov * Math.PI) / 360) * z)
          return { n, x, y, r, z }
        }),
      )
    }
    frame = requestAnimationFrame(render)
  }
  const api = {
    update(next, width, height, bounds) {
      w = width
      h = height
      distance = Math.max(bounds[1], (bounds[0] * h) / w) / (2 * Math.tan((cam.fov * Math.PI) / 360))
      control.minDistance = distance * 0.42
      control.maxDistance = distance * 1.85
      g.width(w).height(h)
      if (data !== next) {
        data = next
        g.graphData(next)
      }
      reset()
    },
    zoom(by) {
      cam.position.setLength(
        Math.max(control.minDistance, Math.min(control.maxDistance, cam.position.length() / by)),
      )
      control.update()
    },
    rotate(on) {
      control.autoRotate = on
    },
    reset,
    visible(on) {
      if (on === visible) return
      visible = on
      if (on) {
        g.resumeAnimation()
        render()
      } else {
        cancelAnimationFrame(frame)
        g.pauseAnimation()
      }
    },
    dispose() {
      visible = false
      cancelAnimationFrame(frame)
      g._destructor()
    },
  }
  render()
  return api
}
