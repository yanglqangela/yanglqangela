import { tech } from './data.js'

// Sources for the editorial selection. Repository discovery runs separately.
const portfolio = 'job-radar/main/content/portfolio.json'
export const slugs = {
  docqa: 'kb-agent',
  offer: 'lq-agent',
  radar: 'job-radar',
  dosh: 'dosh-global',
  research: 'cpi',
  learn: 'zhixing-code',
  skills: 'skillshub',
  crm: 'crm-hermes-mvp',
  asset: 'compute-asset-platform',
}
const names = new Map(
  tech.flatMap(({ id, title }) => [id, ...title.toLowerCase().split('|')].map((label) => [label, id])),
)
for (const [name, id] of Object.entries({
  'spring-boot-starter-web': 'spring',
  'spring-boot-starter-webmvc': 'spring',
  'spring-boot-starter-data-redis': 'redis',
  'mysql-connector-j': 'mysql',
  'spring-boot-starter-flyway': 'flyway',
  'mybatis-plus-spring-boot4-starter': 'mybatis',
  'tavily-python': 'tavily',
  'element-plus': 'element',
  'llm / web search': 'websearch',
  '@dcloudio/uni-app': 'uni',
  pg: 'postgres',
  psycopg: 'postgres',
  mysql2: 'mysql',
}))
  names.set(name, id)

export function mapTools(values) {
  const matches = new Set()
  for (const value of values) {
    const key = value
      .trim()
      .toLowerCase()
      .replace(/\s+v?\d+(\.\d+)*$/, '')
    const id = names.get(key)
    if (id) matches.add(id)
  }
  return [...matches]
}
function plain(v) {
  return typeof v === 'string' && v.trim().length <= 340 ? v.trim() : ''
}
function record(raw, id) {
  const data = JSON.parse(raw)
  if (data?.schemaVersion !== 1 || !Array.isArray(data.projects)) return
  const matches = data.projects.filter((r) => r?.slug === slugs[id])
  if (matches.length !== 1) return
  const item = matches[0]
  if (!plain(item.pitch) || !Array.isArray(item.stack) || !item.stack.every(plain)) return
  const tools = mapTools(item.stack)
  if (!tools.length) return
  // The portfolio describes the DO&SH case. Its short stack predates the
  // source review and cannot replace the implementation's dependencies.
  return {
    zh: plain(item.pitch),
    en: plain(item.pitchEn),
    role: plain(item.role),
    tools: id === 'dosh' ? [] : tools,
  }
}
function requirements(text) {
  const packages = text.split(/\r?\n/).flatMap((line) => {
    const match = line.trim().match(/^([a-z0-9][\w.-]*)(?=\s*(?:\[|[<=>~!;#]|$))/i)
    return match ? [match[1]] : []
  })
  const known = mapTools(packages)
  if (known.length) return { tools: ['python', ...known] }
}
function javascript(text) {
  const { dependencies, devDependencies } = JSON.parse(text)
  const table = (obj) => obj && typeof obj === 'object' && !Array.isArray(obj)
  if (!table(dependencies) || (devDependencies !== undefined && !table(devDependencies))) return
  const tools = mapTools(Object.keys({ ...dependencies, ...devDependencies }))
  if (tools.length) return { tools }
}
function maven(text) {
  const artifacts = [
    ...text.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<artifactId>\s*([^<]+)<\/artifactId>/g),
  ]
  const known = mapTools(artifacts.map((m) => m[1]))
  if (known.length) return { tools: ['java', ...known] }
}
function pawlog(text) {
  const zh = plain(JSON.parse(text)?.description)
  if (zh) return { zh, tools: [] }
}
const files = {
  docqa: [['kb-agent/main/requirements.txt', requirements]],
  offer: [
    ['agent/main/agent/requirements.txt', requirements],
    ['agent/main/backend/pom.xml', maven],
  ],
  radar: [
    ['job-radar/main/requirements.txt', requirements],
    ['job-radar/main/web/package.json', javascript],
  ],
  paw: [['pawlog/main/manifest.webmanifest', pawlog]],
}
// Hand-verified implementation details not listed in the respective manifests.
const manual = { radar: ['bm25'], learn: ['uni'], paw: ['js', 'idb', 'sw', 'ics'] }

export function manifestTools(path, body) {
  const name = path.split('/').at(-1)
  if (name === 'package.json') return javascript(body)?.tools ?? []
  if (name === 'requirements.txt') return requirements(body)?.tools ?? []
  if (name === 'pom.xml') return maven(body)?.tools ?? []
  return []
}

export async function readPublic(url, fetcher, limit = 262144) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5500)
  try {
    const response = await fetcher(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: controller.signal,
    })
    if (response.status === 404) return null
    if (!response.ok || Number(response.headers.get('content-length')) > limit) return
    const body = await response.text()
    if (body.length <= limit) return body
  } catch {
    // Offline, rate limited or blocked by the visitor's network.
  } finally {
    clearTimeout(timer)
  }
}

export async function loadUpdates(projects, fetcher = fetch) {
  const requests = new Map()
  return new Map(
    await Promise.all(
      projects.map(async ({ id, tech: fallback }) => {
        const sources = [...(files[id] || [])]
        if (Object.hasOwn(slugs, id)) sources.unshift([portfolio, record])
        const results = await Promise.all(
          sources.map(async ([path, parse]) => {
            if (!requests.has(path))
              requests.set(
                path,
                readPublic('https://raw.githubusercontent.com/yanglqangela/' + path, fetcher),
              )
            const raw = await requests.get(path)
            try {
              if (raw) return parse(raw, id)
            } catch {
              // Each file can fail independently, including a changed file format.
            }
          }),
        )
        const valid = results.filter(Boolean)
        const tools = new Set([...(manual[id] || []), ...valid.flatMap((v) => v.tools)])
        const complete = valid.length === sources.length && valid.length > 0
        const keep = fallback.filter((tool) => !complete || tools.has(tool))
        const next = [...new Set([...keep, ...tools])]
        const summary = valid.find((v) => v.zh)
        return [
          id,
          {
            tech: next.length ? next : fallback,
            zh: summary?.zh,
            en: summary?.en,
            role: summary?.role,
            sources: sources.map(([path], i) => ({
              label: path.replace('/main/', '/'),
              url: 'https://github.com/yanglqangela/' + path.replace('/main/', '/blob/main/'),
              ok: Boolean(results[i]),
            })),
          },
        ]
      }),
    ),
  )
}
