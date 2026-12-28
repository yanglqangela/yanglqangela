import {
  AdditiveBlending,
  Color,
  DataTexture,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  OctahedronGeometry,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
} from 'three'
import { planetPixels } from './planets.js'

const surfaceVertex = `
varying vec3 eye;
void main(){
  vec4 mv=modelViewMatrix*vec4(position,1.);
  eye=-mv.xyz;
  gl_Position=projectionMatrix*mv;
}`

// One texel per art pixel, including the silhouette and the gap between
// rings. Keep depth so connections pass behind the globe and through gaps.
const globeVertex = `
uniform float size;
varying vec2 coords;
varying vec4 depthZW;
void main(){
  coords=vec2(uv.x,1.-uv.y);
  vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
  center.xy+=position.xy;
  gl_Position=projectionMatrix*center;
  depthZW=vec4(gl_Position.zw,projectionMatrix[2].zw*size);
}`
const globeFragment = `
uniform sampler2D globe;
varying vec2 coords;
varying vec4 depthZW;
void main(){
  vec4 pixel=texture2D(globe,coords);
  if(pixel.a==0.) discard;
  float z=(pixel.a*255.-128.)/64.;
  vec2 clip=depthZW.xy+depthZW.zw*z;
  gl_FragDepth=.5+.5*clip.x/clip.y;
  gl_FragColor=vec4(pixel.rgb,1.);
}`

function addGlobe(body, node, clock) {
  const art = planetPixels(node)
  const texture = new DataTexture(art.pixels, art.side, art.side)
  texture.minFilter = texture.magFilter = NearestFilter
  const size = (art.side / art.radius) * node.radius
  const surface = ornament(
    body,
    new PlaneGeometry(size, size),
    new ShaderMaterial({
      uniforms: { globe: { value: texture }, size: { value: node.radius } },
      vertexShader: globeVertex,
      fragmentShader: globeFragment,
    }),
  )
  surface.material.addEventListener('dispose', () => texture.dispose())

  // Slow, stepped axial rotation. Orbiting the camera still updates the
  // visible hemisphere immediately, including with reduced motion enabled.
  const last = new Quaternion()
  let frame = -1
  surface.onBeforeRender = (_, __, camera) => {
    const tick = Math.floor(clock.value * 8)
    if (frame === tick && Math.abs(last.dot(camera.quaternion)) > 0.999999) return
    frame = tick
    last.copy(camera.quaternion)
    art.paint(camera.matrixWorldInverse.elements, tick / 8)
    texture.needsUpdate = true
  }
}

// Technology nodes are cut crystals. Derivatives give each triangle a flat
// face without needing separate materials or outlines.
const crystal = `
uniform vec3 tint;
varying vec3 eye;
void main(){
  vec3 n=normalize(cross(dFdx(-eye),dFdy(-eye)));
  float diffuse=dot(n,normalize(vec3(-.78,.76,.35)));
  vec3 base=mix(vec3(.055,.17,.55),tint,clamp(.53+.75*diffuse,0.,1.));
  base+=vec3(.64,.72,.89)*max(0.,diffuse);
  base+=.23*pow(1.-max(0.,dot(n,normalize(eye))),2.);
  gl_FragColor=vec4(base,1.);
}`

const haloVertex = `
varying vec2 coords;
void main(){
  coords=uv*2.-1.;
  vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
  center.xy+=position.xy;
  gl_Position=projectionMatrix*center;
}`
const halo = `
uniform vec3 tint;
uniform float star, strong;
varying vec2 coords;
void main(){
  float r=length(coords);
  float day=clamp(.45+dot(coords,vec2(-1.,1.)),0.,1.);
  float glow=(.12+.16*strong)*exp(-r*r*5.) + (.04+.24*day)*exp(-max(0.,r-.198)*32.);
  if(star>.5) glow=.42*exp(-r*r*7.)+.56*exp(-min(abs(coords.x),abs(coords.y))*75.)*(1.-r);
  gl_FragColor=vec4(tint,glow*(1.-smoothstep(.6,1.,r)));
}`

function ornament(body, geometry, material) {
  const obj = new Mesh(geometry, material)
  obj.raycast = () => {}
  body.add(obj)
  return obj
}

export function world(n, time) {
  const size = n.radius
  const gem = n.kind === 'tech'
  const uniforms = {
    tint: { value: new Color(n.color).convertLinearToSRGB() },
    star: { value: Number(gem) },
    strong: { value: Number(n.focus) },
  }
  // Keep a spherical pick target. A quad would intercept clicks in empty
  // space around the planet and block dragging a node behind it.
  const body = gem
    ? new Mesh(
        n.dot ? new OctahedronGeometry(size) : new IcosahedronGeometry(size, 0),
        new ShaderMaterial({ uniforms, vertexShader: surfaceVertex, fragmentShader: crystal }),
      )
    : new Mesh(new SphereGeometry(size, 20, 14), new MeshBasicMaterial({ visible: false }))
  if (gem) body.rotation.set(0.2, 0.57, n.dot ? 0 : -0.16)
  else addGlobe(body, n, time)
  ornament(
    body,
    new PlaneGeometry(10 * size, 10 * size),
    new ShaderMaterial({
      uniforms,
      vertexShader: haloVertex,
      fragmentShader: halo,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  )
  return body
}
