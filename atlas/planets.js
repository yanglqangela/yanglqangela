// Each strip runs from the night side to the sunlit rim. The second strip
// gives land or storm belts a different hue without adding smooth gradients.
const colors = {
  violet: [
    '181340 322166 503099 754bcd a173fe c99bff e5cdff fff3ff',
    '291854 572474 9c388f e45298 ff8799 ffc494 ffe2b0 fff8de',
  ],
  mint: [
    '09183f 0f2661 104595 146ac3 239deb 4ad8f6 96f6ff edffff',
    '0b284c 093c56 08666f 0aa78e 22dda0 8affad cdffaf f4fff0',
  ],
  lagoon: [
    '0e1839 0d3156 095373 047d8a 12adb2 31dfcb 8cfff0 eafffa',
    '152245 195379 1d87ae 56c7cf 77e5d8 abf9ce d8ffd8 fffff0',
  ],
  ice: [
    '131345 1f2373 303eac 465de7 638afa 8fbdff b9e2ff ecffff',
    '142962 22429a 3066b3 289bd5 43daec 82fbfc c6fffd fcffff',
  ],
  sunset: [
    '271449 47205b 86316b ce416c f97064 ffad69 ffda8e fff8ce',
    '301747 66244a a94149 e96843 ff9e4d ffd156 fff48c fffff1',
  ],
  rose: [
    '251445 482063 7e2d88 b543a6 e862bf ff95da ffc7ef fff5f9',
    '241956 372688 6344be 9b63f1 c58bfd efa4ff ffd2f9 ffffff',
  ],
}
const strip = (s) => s.split(' ').map((c) => parseInt(c, 16))
const palettes = Object.fromEntries(Object.entries(colors).map(([key, pair]) => [key, pair.map(strip)]))
const gold = strip('3e255e 7d3880 c76589 ff9b70 ffd16b ffeaaa fffff2')
const halo = strip('20154d 4a3486 7054cb b58df8 e5cfff')
const families = { ai: 'mint', work: 'violet', life: 'sunset', oss: 'rose', discovered: 'rose', lab: 'ice' }
const accents = { asset: 'ice', dosh: 'rose', docqa: 'lagoon', research: 'ice' }
const { abs, cos, sin, sqrt, floor, min, max } = Math

function basis(tilt, pitch) {
  return [
    [cos(tilt), sin(tilt), 0],
    [-sin(tilt) * cos(pitch), cos(tilt) * cos(pitch), sin(pitch)],
    [sin(tilt) * sin(pitch), -cos(tilt) * sin(pitch), cos(pitch)],
  ]
}

function project(axis, view) {
  if (!view) return axis
  const [x, y, z] = axis
  return [0, 1, 2].map((i) => x * view[i] + y * view[i + 4] + z * view[i + 8])
}

const ringAxes = basis(0.34, 0.32)
const outerRing = 1.93

// Extents of the projected disc, in planet radii, for label placement.
export function ringExtent(view) {
  const [x, y] = project(ringAxes[1], view)
  return [x, y].map((v) => outerRing * sqrt(max(0, 1 - v * v)))
}

// A tiny orthographic ray caster shared by the WebGL scene, static fallback
// and profile artwork. Alpha stores signed depth (0 = empty) for the scene.
export function planetPixels(node, radius = node.rings ? 22 : node.group === 'lab' ? 8 : 12) {
  const seed = [...node.id].reduce((v, c) => (v * 31 + c.charCodeAt(0)) % 157, 0)
  const family = Object.hasOwn(accents, node.id) ? accents[node.id] : families[node.group] || 'violet'
  const [base, accent] = palettes[family]
  const gas = ['dohx', 'dosh', 'docqa'].includes(node.id) || (family !== 'mint' && seed % 3 === 1)
  const half = node.rings ? 2 * radius : radius + 1
  const side = 2 * half
  const pixels = new Uint8Array(side * side * 4)
  // East, north and the prime meridian rotate with the camera. Only
  // longitude advances with time, so the clouds follow the planet's tilt.
  const [east, north, front] = node.rings ? ringAxes : basis(sin(seed) * 0.55, cos(seed) * 0.34)
  function paint(view, seconds = 0) {
    const [a, b, c] = project(north, view)
    const [ex, ey, ez] = project(east, view)
    const [fx, fy, fz] = project(front, view)
    const ringZ = (c < 0 ? -1 : 1) * max(0.05, abs(c))
    const spin = seed + seconds * 0.074
    const edge = (1 - 1 / radius) ** 2
    const outer = (1 + 0.8 / radius) ** 2
    let index = 0
    for (let j = 0; j < side; j++) {
      const y = (half - j - 0.5) / radius
      for (let i = 0; i < side; i++, index += 4) {
        const x = (i - half + 0.5) / radius
        const rr = x * x + y * y
        const surface = rr <= 1
        let z = surface ? sqrt(1 - rr) : 0
        let color
        if (node.rings && rr < 4) {
          // Intersect the equator first. A ring behind the sphere is hidden.
          const rz = -(a * x + b * y) / ringZ
          const r = sqrt(rr + rz * rz)
          if (rz > z || !surface) {
            const shade = x > 0 && rz < 0 ? 2 : 0
            if (r >= 1.29 && r < 1.72) {
              const level = r < 1.36 ? 2 : r < 1.43 ? 4 : r < 1.6 ? 6 : r < 1.68 ? 4 : 2
              color = gold[level - shade]
            } else if (r >= 1.8 && r < outerRing) {
              color = halo[(r < 1.88 ? 4 : 3) - shade]
            }
            if (color) z = rz
          }
        }
        if (!color && surface) {
          const u = Math.atan2(x * ex + y * ey + z * ez, x * fx + y * fy + z * fz) + spin
          const v = a * x + b * y + c * z
          const sun = -0.58 * x + 0.72 * y + 0.39 * z
          const dither = (i + j) % 2 ? 0.13 : -0.13
          let light = 2.3 + 3.63 * sun + dither
          let land
          if (gas) {
            const lat = v + (1 - v * v) * (0.044 * sin(4 * u + 9 * v) + 0.021 * cos(9 * u - 7 * v))
            land = (lat > 0.52 && lat < 0.66) || (lat > 0.11 && lat < 0.19) || (lat < -0.43 && lat > -0.56)
            light += 0.75 * sin(lat * 19) + 0.42 * sin(lat * 42) + (land ? 0.9 : 0)
          } else {
            const field =
              sin(u * 4 + 7 * v) +
              cos(3 * u - 10 * v) +
              sin(u * 7 + 14 * v) * 0.55 +
              cos(u * 11 - 21 * v) * 0.32
            land = field > 0.12
            light += land ? (field > 1.2 ? 0.5 : 0) : -0.65
            if (sin(21 * v + 2 * cos(3 * u)) + sin(7 * u + 9 * v) > 1.55 || abs(v) > 0.91) light += 2.1
          }
          const ramp = land ? accent : base
          color = ramp[max(0, min(7, floor(light + 0.5)))]
          if (rr > edge) color = base[sun > 0.24 ? 7 : sun > -0.24 ? 5 : 3]
        } else if (!color && rr < outer) color = 0x0b0d2c
        pixels[index] = color >> 16
        pixels[index + 1] = color >> 8
        pixels[index + 2] = color
        pixels[index + 3] = color ? Math.round(128 + 64 * z) : 0
      }
    }
    return pixels
  }
  return { side, radius, pixels, paint }
}
