// Manual snapshot of exactly the calendar shown to signed-out visitors.
// No personal token, repository names or private activity details are used.
import { writeFile } from 'node:fs/promises'
import { renderCity } from './city.mjs'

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
for (const [, id, value] of html.matchAll(
  /<tool-tip\b[^>]*\bfor="(contribution-day-component-[\d-]+)"[^>]*>(No|[\d,]+) contributions?\b/g,
)) {
  counts.set(id, value === 'No' ? 0 : Number(value.replaceAll(',', '')))
}
const days = []
for (const [tag] of html.matchAll(/<td\b[^>]*\bdata-date="[\d-]+"[^>]*>/g)) {
  const date = tag.match(/data-date="(\d{4}-\d\d-\d\d)"/)?.[1]
  const count = counts.get(tag.match(/id="([^"]+)"/)?.[1])
  const level = Number(tag.match(/data-level="([0-4])"/)?.[1])
  if (!date || !Number.isInteger(count) || !Number.isInteger(level) || count > 0 !== level > 0)
    throw Error('Invalid calendar day')
  days.push({ date, level, count })
}
days.sort((a, b) => a.date.localeCompare(b.date))
if (
  days.length < 365 ||
  days.length > 371 ||
  days.some(({ date }, i) => Date.parse(date) !== Date.parse(days[0].date) + i * 86400000) ||
  days.reduce((sum, day) => sum + day.count, 0) !== Number(total?.replaceAll(',', ''))
)
  throw Error('Incomplete public calendar. Keeping the previous snapshot.')

const data = { count: Number(total.replaceAll(',', '')), from: days[0].date, to: days.at(-1).date }
for (const name of ['activity', 'activity-mobile']) {
  for (const variant of ['', '-still']) {
    const target = new URL('../assets/' + name + variant + '.svg', import.meta.url)
    await writeFile(target, renderCity(data, name.endsWith('mobile'), !variant))
  }
}
console.log(total + ' contributions · ' + data.from + ' – ' + data.to)
