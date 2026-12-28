// Manual snapshot of exactly the calendar shown to signed-out visitors.
// No personal token, repository names or private activity details are used.
import { writeFile } from 'node:fs/promises'

const source = 'https://github.com/users/yanglqangela/contributions'
const html = await fetch(source, {
  credentials: 'omit',
  headers: { Accept: 'text/html', 'Accept-Language': 'en-US' },
  signal: AbortSignal.timeout(20000),
}).then((response) => {
  if (!response.ok) throw Error('Public calendar HTTP ' + response.status)
  return response.text()
})
const total = html.match(/([\d,]+)\s+contributions?\s+in\s+the\s+last\s+year/i)?.[1]
const counts = new Map()
for (const [, id, value] of html.matchAll(/<tool-tip\b[^>]*\bfor="(contribution-day-component-[\d-]+)"[^>]*>(No|[\d,]+) contributions?\b/g)) {
  counts.set(id, value === 'No' ? 0 : Number(value.replaceAll(',', '')))
}
const days = []
for (const [tag] of html.matchAll(/<td\b[^>]*\bdata-date="[\d-]+"[^>]*>/g)) {
  const date = tag.match(/data-date="(\d{4}-\d\d-\d\d)"/)?.[1]
  const count = counts.get(tag.match(/id="([^"]+)"/)?.[1])
  const level = Number(tag.match(/data-level="([0-4])"/)?.[1])
  if (!date || !Number.isInteger(count) || !Number.isInteger(level) || (count > 0) !== (level > 0))
    throw Error('Invalid calendar day')
  days.push({ date, level, count })
}
days.sort((a, b) => a.date.localeCompare(b.date))
if (
  days.length < 365 || days.length > 371 ||
  days.some(({ date }, i) => Date.parse(date) !== Date.parse(days[0].date) + i * 86400000) ||
  days.reduce((sum, day) => sum + day.count, 0) !== Number(total?.replaceAll(',', ''))
) throw Error('Incomplete public calendar. Keeping the previous snapshot.')

const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
const inks = ['#202d42', '#104d43', '#147c57', '#28b576', '#68ef9b']
const span = days[0].date + ' – ' + days.at(-1).date
const offset = new Date(days[0].date).getUTCDay()
const weeks = Math.ceil((days.length + offset) / 7)
const box = (x, y, w, h, color) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`
const label = (x, y, text, size, style = '') => `<text x="${x}" y="${y}" font-size="${size}" ${style}>${text}</text>`

// The snake is an overlay. It never substitutes for a day's contribution level.
function trail(step, size, x, y) {
  const frames = []
  const length = weeks + 14
  for (let i = 0; i <= length; i++) {
    const col = i - 3
    const row = Math.round(3 + 1.5 * Math.sin(col * 0.52) + 1.25 * Math.cos(col * 0.26))
    frames.push(`${(100 * i / length).toFixed(3)}%{transform:translate(${x + col * step}px,${y + row * step}px)}`)
  }
  const segments = []
  const colors = ['#cbffe9', '#78ffce', '#43e4b0', '#22c398', '#1e9e83', '#1a7c6e', '#155e58']
  for (let i = colors.length - 1; i >= 0; i--) {
    const pad = i > 3 ? 2 : i ? 1 : 0
    const unit = size / 16
    const face = i ? '' : `<g transform="scale(${unit})">
      <path fill="#071e2e" d="M10 2h3v3h-3zm0 9h3v3h-3z"/>
      <path fill="#ff829d" d="M16 7h4V5h3v2h-2v2h2v2h-3V9h-4z"/>
    </g>`
    segments.push(`<g class="tail" style="animation-delay:${(i * 0.24 - 6.2).toFixed(2)}s">${box(pad, pad, size - pad * 2, size - pad * 2, colors[i])}${face}</g>`)
  }
  return `<style>
  @keyframes slither{${frames.join('')}}
  .tail{animation:slither ${(length * 0.24).toFixed(2)}s linear infinite}
  @media (prefers-reduced-motion:reduce){.tail{display:none;animation:none}}
  </style>
  <clipPath id="field"><rect x="${x}" y="${y}" width="${weeks * step}" height="${7 * step}"/></clipPath>
  <g clip-path="url(#field)">${segments.join('')}</g>`
}
function activity(mobile, moving) {
  const w = mobile ? 576 : 1088, h = mobile ? 195 : 228
  const step = Math.floor((w - 26) / weeks)
  const size = step - (mobile ? 2 : 4)
  const x = Math.round((w - step * weeks + step - size) / 2)
  const y = mobile ? 79 : 74
  const paths = inks.map(() => [])
  const labels = []
  for (const [i, { date, level }] of days.entries()) {
    const col = Math.floor((i + offset) / 7)
    const left = x + col * step
    const top = y + ((i + offset) % 7) * step
    paths[level].push(`M${left} ${top}h${size}v${size}h-${size}Z`)
    if (date.endsWith('-01') && col < weeks - 2) {
      const month = months[Number(date.slice(5, 7)) - 1]
      labels.push(label(left, y - 10, month, mobile ? 16 : 14))
    }
  }
  const lx = mobile ? w - 154 : w - 157, ly = mobile ? h - 29 : 17
  const bold = 'font-weight="700" fill="#ecf4ff"'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="title desc">
  <title id="title">yanglqangela · ${total} GitHub contributions</title>
  <desc id="desc">GitHub calendar, ${span}. Brighter greens show more contributions per day.</desc>
  <rect x="1" y="1" width="${w-2}" height="${h-2}" rx="12" fill="#0c1425" stroke="#263751" stroke-width="2"/>
  <g fill="#aabaD1" font-family="Segoe UI,Arial,sans-serif">
    <path d="M${x} 24h8v-6h4v-6h4v20h4v-8h9" stroke="#6cf5c6" stroke-width="3" fill="none"/>
    ${label(x+41,32,'GitHub activity',mobile ? 24 : 20,bold)}
    ${label(mobile ? w-x : x+221,32,total+' contributions',mobile ? 22 : 18,'fill="#7df4c1" font-weight="600"'+(mobile ? ' text-anchor="end"' : ''))}
    ${label(mobile ? x : x+412,mobile ? h-16 : 31,span,mobile ? 17 : 16)}
    ${label(lx-10,ly+13,'Less',15,'text-anchor="end"')}
    ${inks.map((color,i)=>box(lx+i*18,ly,14,14,color)).join('')}
    ${label(lx+96,ly+13,'More',15)}
    ${labels.join('')}
  </g>
  ${paths.map((cells,i)=>`<path fill="${inks[i]}" d="${cells.join('')}"/>`).join('\n  ')}
${moving ? trail(step, size, x, y) : ''}
</svg>\n`
}
for (const name of ['activity', 'activity-mobile']) {
  for (const variant of ['', '-still']) {
    const target = new URL('../assets/' + name + variant + '.svg', import.meta.url)
    await writeFile(target, activity(name.endsWith('mobile'), !variant))
  }
}
console.log(total + ' contributions · ' + span)
