import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three'

// Draw a tapered, camera-facing ribbon on a quadratic curve in world space.
// All moving highlights share one clock regardless of display refresh rate.
const pathVertex = `
uniform vec3 startPos, endPos, lift;
uniform float bright;
varying vec2 line;
varying float fade;
void main(){
  float t=uv.x;
  line=vec2(t,uv.y*2.-1.);
  vec3 p=mix(startPos,endPos,t)+4.*lift*t*(1.-t);
  vec3 dir=endPos-startPos+4.*lift*(1.-2.*t);
  vec4 current=modelViewMatrix*vec4(p,1.);
  vec3 tangent=mat3(modelViewMatrix)*dir;
  vec3 across=normalize(cross(current.xyz,tangent));
  float width=mix(2.45,5.5,bright);
  current.xyz+=across*line.y*width;
  fade=clamp(1.4+current.z*.0008,.27,1.);
  gl_Position=projectionMatrix*current;
}`
const pathFragment = `
uniform vec3 tint;
uniform float clock, offset, bright, theme;
varying vec2 line;
varying float fade;
void main(){
  float t=line.x;
  float r=abs(line.y);
  float aa=clamp(fwidth(line.y)*.48,.001,.92);
  float core=.16;
  float stroke=1.-smoothstep(max(0.,core-aa),core+aa,r);
  float glow=exp(-r*r*4.8)*.32;
  float track=mix(.42,.97,bright)*stroke+glow*mix(.23,.68,bright);
  float u=fract(t*1.3-.16*clock+offset);
  float streak=exp(-17.*u)*exp(-r*r*4.);
  float pulse=exp(-(u-.5)*(u-.5)*144.-r*r*3.);
  float beam=bright*mix(streak,pulse,theme);
  vec3 light=mix(tint,vec3(.92,1.,1.),beam*.85);
  gl_FragColor=vec4(light,min(1.,track+beam)*fade);
}`
export function route(link, time) {
  const hot = link.hot,
    theme = link.type === 'theme'
  const tint = hot ? link.color : theme ? '#9894ce' : '#658fc2'
  const materials = new ShaderMaterial({
    uniforms: {
      tint: { value: new Color(tint).convertLinearToSRGB() },
      clock: time,
      bright: { value: Number(hot) },
      theme: { value: Number(theme) },
      offset: { value: 0 },
      startPos: { value: new Vector3() },
      endPos: { value: new Vector3() },
      lift: { value: new Vector3() },
    },
    vertexShader: pathVertex,
    fragmentShader: pathFragment,
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
    blending: AdditiveBlending,
  })
  materials.forceSinglePass = true
  const mesh = new Mesh(new PlaneGeometry(1, 1, 52, 1), materials)
  mesh.raycast = () => {}
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  return mesh
}

export function connect(obj, { start, end }, edge) {
  // Returning true skips the library's default positioning and visibility step.
  obj.visible = true
  const u = obj.material.uniforms
  const a = u.startPos.value.copy(start),
    b = u.endPos.value.copy(end)
  const direction = (edge.source.id + edge.target.id).length
  u.offset.value = direction * 0.24
  const k = (edge.type === 'theme' ? 0.132 : 0.067) * (direction % 2 ? 1 : -1)
  u.lift.value.set((b.y - a.y) * k, (a.x - b.x) * k, a.distanceTo(b) * k * 0.82)
  return true
}

// Actual points at several distances give the sky parallax. The inner dust
// disc sits near the graph, with the distant sky behind all selectable objects.
export function stars(eye, pixelRatio) {
  const pos = [],
    attributes = []
  let s = 219
  function rnd() {
    s = (Math.imul(s, 1664525) + 1013904223) | 0
    return (s >>> 0) / 4294967296
  }
  for (let i = 0; i < 7800; i++) {
    const a = Math.PI * 2 * rnd()
    if (i < 6100) {
      const y = rnd() * 2 - 1,
        r = Math.sqrt(1 - y * y)
      const radius = eye * (1.4 + rnd() * 2.9)
      pos.push(radius * r * Math.cos(a), radius * y, radius * r * Math.sin(a))
    } else {
      const r = eye * (0.37 + 0.39 * rnd())
      const x = Math.cos(a) * r,
        z = Math.sin(a) * r
      pos.push(x, x * 0.21 - z * 0.31 + (rnd() + rnd() - 1) * 0.11 * eye, z)
    }
    const large = rnd() ** 8
    attributes.push(
      0.95 + large * (i < 6100 ? 4 : 2.3),
      rnd(),
      (i < 6100 ? 0.68 : 0.35) * (0.35 + rnd() * 0.65),
    )
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geometry.setAttribute('details', new Float32BufferAttribute(attributes, 3))
  const field = new Points(
    geometry,
    new ShaderMaterial({
      uniforms: { ratio: { value: pixelRatio }, eyeDistance: { value: eye } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: `
      uniform float ratio,eyeDistance;
      attribute vec3 details;
      varying vec4 col;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        float depth=-p.z/eyeDistance;
        gl_PointSize=clamp(details.x*ratio*1.8/max(.7,depth),1.,7.*ratio);
        col=vec4(mix(vec3(.39,.53,1),vec3(.82,.98,1.),details.y),details.z*smoothstep(.2,.66,depth));
      }`,
      fragmentShader: `
      varying vec4 col;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(col.rgb,col.a*(1.-smoothstep(.08,.96,r)));
      }`,
    }),
  )
  field.raycast = () => {}
  field.renderOrder = -2
  return field
}
