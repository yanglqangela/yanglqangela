import {
  AdditiveBlending,
  Color,
  DoubleSide,
  IcosahedronGeometry,
  Mesh,
  OctahedronGeometry,
  PlaneGeometry,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three'

// The same surface stays attached to the world as the viewer moves. Light
// direction is in view space, so the terminator is visible from either side.
const surfaceVertex = `
varying vec3 local, normalView, eye;
void main(){
  local=position;
  normalView=normalMatrix*normal;
  vec4 mv=modelViewMatrix*vec4(position,1.);
  eye=-mv.xyz;
  gl_Position=projectionMatrix*mv;
}`

const planet = `
uniform mat3 normalMatrix;
uniform vec3 tint, pole;
uniform float seed, clock, banded, hasRing;
varying vec3 local, normalView, eye;

float hash(vec3 p){
  p=fract(p*vec3(.1031,.11369,.13787));
  p+=dot(p,p.yxz+19.19);
  return fract((p.x+p.y)*p.z);
}
float noise(vec3 p){
  vec3 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  vec2 a=mix(vec2(hash(i),hash(i+vec3(0,0,1))),vec2(hash(i+vec3(1,0,0)),hash(i+vec3(1,0,1))),f.x);
  vec2 b=mix(vec2(hash(i+vec3(0,1,0)),hash(i+vec3(0,1,1))),vec2(hash(i+vec3(1,1,0)),hash(i+1.)),f.x);
  vec2 c=mix(a,b,f.y);
  return mix(c.x,c.y,f.z);
}
float terrain(vec3 p) {
  float v=0., amp=.52;
  const mat3 rot=mat3(.0,.8,.6, -.8,.36,-.48, -.6,-.48,.64);
  for(int i=0;i<6;i++){
    v+=amp*noise(p);
    p=rot*p*2.08+vec3(11.2,8.4,17.5);
    amp*=.5;
  }
  return v;
}
void main(){
  vec3 n=normalize(normalView), v=normalize(eye), p=normalize(local);
  vec3 light=normalize(vec3(-.87,.79,.31+sin(seed)*.22));
  float sun=dot(n,light);
  float day=smoothstep(-.22,.7,sun);
  float rim=1.-clamp(dot(n,v),0.,1.);
  float a=clock*.027+seed;
  vec3 q = p;
  q.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
  q+=seed;
  float field=terrain(q*3.4);
  float warp=terrain(q*6.5+field*2.5);
  float lat=dot(p,pole)+.25*(warp-.5)+.18*(field-.5);
  float belts=terrain(vec3(1.,lat*14.+seed,1.)+.44*field);
  float clouds=terrain(q*10.+vec3(2.2*warp,field*3.,warp*2.));
  float density=mix(field*.55+warp*.45, belts*.75+clouds*.25,banded);
  vec3 ocean=vec3(.025,.044,.123)+tint*vec3(.11,.22,.36);
  vec3 albedo=mix(ocean,tint,smoothstep(.3,.64,density));
  float ice=smoothstep(.52,.69,clouds*.67+density*.33);
  albedo=mix(albedo,vec3(.98,1.,1.),ice*.71);
  albedo+=tint*.23*smoothstep(.49,.53,density)*(1.-smoothstep(.53,.57,density));
  float sheen=pow(max(0.,dot(n,normalize(v+light))),22.)*(1.-ice);
  vec3 night=vec3(.009,.017,.058)+tint*(.054+.10*warp);
  vec3 col=mix(night,albedo*(.54+.58*max(.0,sun)),day);
  col+=vec3(.24,.31,.36)*sheen*(.22+clouds);
  // Scattered settlements are visible only on the dark side of rocky worlds.
  float lights=smoothstep(.78,.96,noise(q*72.))*smoothstep(.46,.58,field);
  col+=mix(tint,vec3(1.,.85,.64),.45)*lights*(1.-day)*(1.-banded)*.94;
  // Ring plane intersects the path from the surface to the key light.
  vec3 axis=normalize(normalMatrix*pole);
  float t=-dot(n,axis)/(dot(light,axis)+.00001);
  float d=length(n+t*light);
  float shadow=step(0.,t)*smoothstep(1.17,1.27,d)*(1.-smoothstep(1.74,1.86,d));
  col*=1.-hasRing*shadow*.48;
  col+=vec3(.11,.22,.44)*max(0.,dot(n,normalize(vec3(.82,-.75,-.33))))*.51;
  col+=tint*(.15+.65*day)*pow(rim,2.);
  col+=mix(tint,vec3(1),.65)*(.4+.58*day)*pow(rim,6.);
  gl_FragColor=vec4(col,1.);
}`

// Technology nodes are cut crystals. Derivatives give each triangle a flat
// face without needing separate materials or outlines.
const crystal = `
uniform vec3 tint;
varying vec3 local, normalView, eye;
void main(){
  vec3 n=normalize(cross(dFdx(-eye),dFdy(-eye)));
  float diffuse=dot(n,normalize(vec3(-.78,.76,.35)));
  vec3 base=mix(vec3(.055,.17,.55),tint,clamp(.53+.75*diffuse,0.,1.));
  base+=vec3(.64,.72,.89)*max(0.,diffuse);
  base+=.23*pow(1.-max(0.,dot(n,normalize(eye))),2.);
  gl_FragColor=vec4(base,1.);
}`

const ringVertex = `
varying vec3 offset, light;
uniform float size;
void main(){
  offset=position/size;
  light=normalize(vec3(-.87,.79,.32)*mat3(modelViewMatrix));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const rings = `
uniform vec3 tint;
varying vec3 offset, light;
void main(){
  float r=length(offset);
  float ray=max(0.,-dot(offset,light));
  float shade=smoothstep(.86,1.08,length(offset+ray*light));
  float grains=.56+.16*sin(127.*r)+.11*sin(250.*r)+.16*sin(48.*r);
  grains=mix(grains,.52,smoothstep(.02,.09,fwidth(r)));
  float band=smoothstep(1.12,1.42,r)*(1.-smoothstep(1.76,1.92,r));
  float gap=smoothstep(.013,.023,abs(r-1.59));
  float thick=grains*band*gap;
  float thin=1.-smoothstep(.003,.022,min(abs(r-2.03),abs(r-1.27)));
  vec3 col=mix(tint,vec3(.97,1.,1.),smoothstep(1.67,1.75,r)*.47+grains*.34);
  gl_FragColor=vec4(col*(.24+.88*shade),clamp(thick*1.13+thin*.68,0.,1.));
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
  float glow=(.15+.23*strong)*exp(-r*r*5.) + (.16+.64*day)*exp(-max(0.,r-.198)*37.);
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
  const seed = [...n.id].reduce((v, c) => (v * 31 + c.charCodeAt(0)) % 157, 0)
  const pole = new Vector3(-0.32, 0.9, 0.35).normalize()
  if (!n.rings) pole.set(Math.sin(seed) * 0.78, 1, Math.cos(seed) * 0.37).normalize()
  const tint = new Color(n.color).convertLinearToSRGB()
  if (!gem && !n.rings) tint.offsetHSL(0.043 * Math.sin(seed), 0, 0.05 * Math.cos(seed))
  const uniforms = {
    clock: time,
    seed: { value: seed * 0.081 },
    banded: { value: [0.05, 0.34, 0.92, 0.76][seed % 4] },
    tint: { value: tint },
    size: { value: size },
    pole: { value: pole },
    hasRing: { value: Number(n.rings) },
    star: { value: Number(gem) },
    strong: { value: Number(n.focus) },
  }
  const shape = gem
    ? n.dot
      ? new OctahedronGeometry(size)
      : new IcosahedronGeometry(size, 0)
    : new SphereGeometry(size, n.rings ? 80 : 48, n.rings ? 56 : 32)
  const body = new Mesh(
    shape,
    new ShaderMaterial({
      uniforms,
      vertexShader: surfaceVertex,
      fragmentShader: gem ? crystal : planet,
    }),
  )
  if (gem) body.rotation.set(0.2, 0.57, n.dot ? 0 : -0.16)
  if (n.rings) {
    const disc = ornament(
      body,
      new RingGeometry(1.12 * size, 2.07 * size, 160),
      new ShaderMaterial({
        uniforms,
        vertexShader: ringVertex,
        fragmentShader: rings,
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
      }),
    )
    disc.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), pole)
    disc.renderOrder = 2
  }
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
