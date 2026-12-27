import { owner, tech, projects, all, byId } from './data.js'
import { readPublic, slugs, mapTools, manifestTools } from './live.js'

const account = 'yanglqangela'
const api = 'https://api.github.com/'
const cacheKey = 'atlas-discovery-v1'
const reserved = new Set([
  account,
  account + '.github.io',
  '.github',
  'dohx-main',
  'dohx',
  ...Object.values(slugs),
  ...projects.flatMap((p) => [p.repo?.split('/').at(-1), ...p.title.toLowerCase().split('|')]),
])
const practice =
  /(?:^|[\s._/-])(?:toy|toys|playground|demo|sandbox|study|studies|learning|learn|tutorials?|exercises?|practice|examples?|homework|homeworks|assignments?|coursework|boilerplate|starter|template|clone|fork|hello[-_ ]?world|tic[-_ ]?tac[-_ ]?toe|todo[-_ ]?(?:list|app)|calculator)(?:$|[\s._/-])|练手|小练习|练习项目|学习笔记|课程作业|学习实践|教学示例|入门示例|玩具项目|仿写|学习.{0,12}(?:过程|实践)/i
const normalized = (s) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '')

function original(r) {
  if (!r || r.owner?.login !== account || r.owner.id !== 162299059 || !Number.isSafeInteger(r.id))
    return false
  if (
    r.fork !== false ||
    r.private !== false ||
    r.visibility !== 'public' ||
    r.archived ||
    r.disabled ||
    r.is_template ||
    r.mirror_url
  )
    return false
  if (typeof r.name !== 'string' || !/^[a-z0-9._-]{1,100}$/i.test(r.name) || /^\.+$/.test(r.name))
    return false
  if (r.full_name !== account + '/' + r.name) return false
  const topics = Array.isArray(r.topics) ? r.topics : []
  return !topics.includes('atlas-hide') && r.size !== 0
}
function doshMatch(r) {
  if (Array.isArray(r.topics) && r.topics.includes('atlas-dosh')) return 3
  const name = r.name.toLowerCase().replace(/[-._]/g, '')
  if (/^do(?:and)?shoverseaswebsite(?:geo)?$/.test(name)) return 4
  if (/^do(?:and)?shglobal$/.test(name)) return 2
  return /^do(?:and)?sh$/.test(name) ? 1 : 0
}
export function candidate(r) {
  return original(r) && !reserved.has(r.name.toLowerCase()) && !doshMatch(r)
}
// A case hosted in Job Radar can later have its own source repository.
// Never guess from an incidental mention in another project's README.
async function doshSource(repos, fetcher) {
  const possible = repos
    .filter(
      (r) => original(r) && doshMatch(r) && !exercise(r) && r.name !== 'job-radar' && r.name !== account,
    )
    .sort((a, b) => doshMatch(b) - doshMatch(a))
  if (!possible.length || (possible.length > 1 && doshMatch(possible[0]) === doshMatch(possible[1]))) return
  const repo = possible[0]
  const loaded = new Map()
  const tree = await repositoryTree(repo, fetcher)
  const manifests = tree && manifestPaths(tree).slice(0, 6)
  if (manifests?.length) {
    await Promise.all(
      manifests.map(async (path) => {
        const body = await readPublic(
          'https://raw.githubusercontent.com/' + repo.full_name + '/HEAD/' + path,
          fetcher,
        )
        if (body) loaded.set(path, body)
      }),
    )
  }
  if (!loaded.size)
    for (const file of ['package.json', 'web/package.json', 'frontend/package.json']) {
      const body = await readPublic(
        'https://raw.githubusercontent.com/' + repo.full_name + '/HEAD/' + file,
        fetcher,
      )
      if (body) {
        loaded.set(file, body)
        break
      }
      if (body === undefined) break
    }
  if (!repo.language && !loaded.size) return
  return {
    url: owner + repo.name,
    tools: toolsFor(repo, tree || [], loaded).filter((id) => knownTools.has(id)),
  }
}
function exercise(r) {
  const topics = Array.isArray(r.topics) ? r.topics : []
  return (
    practice.test([r.name, ...topics].join(' ')) || practice.test(normalized(r.description).slice(0, 150))
  )
}

// A clear purpose and usage instructions have to accompany the actual code.
// Ignore logos, fenced code, HTML comments and auto-generated starter text.
function documentation(markdown, about) {
  const text = markdown
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^\s*(```|~~~)[\s\S]*?^\s*\1.*$/gm, '')
    .replace(/!\[[^\]\n]*\]\([^\)\n]*\)/g, '')
    .replace(/\[([^\]\n]*)\]\([^\)\n]*\)/g, '$1')
    .replace(/<[^>\n]+>/g, ' ')
    .replace(/https?:\/\/\S+/g, '')
  const intro = text.split(/\n#{2,}\s/)[0].slice(0, 450)
  if (
    practice.test(intro.split('\n').slice(0, 3).join(' ')) ||
    /bootstrapped with create react app|bootstrapped with .?create-next-app|this template provides a minimal setup|a new flutter project/i.test(
      intro,
    )
  )
    return
  const prose = text.replace(/^#{1,6}\s.*$/gm, '').replace(/[*_>\x60]/g, '')
  const words = prose.match(/[a-zA-Z0-9]+|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu) || []
  if (words.length < 65 || (text.match(/^#{2,4}\s+\S/gm) || []).length < 2) return
  if (
    !/\b(?:installation|install|usage|quick[- ]?start|getting started|deploy(?:ment)?|run(?:ning)?|build|setup|configuration|api reference)\b|使用|部署|运行|开始|示例|配置|启动|安装/i.test(
      markdown,
    )
  )
    return
  const purpose = [about, ...prose.split('\n')]
    .map(normalized)
    .find((s) => s.length >= 12 && !/^[#|+*!\-]|https?:\/\/|[<>]/i.test(s))
  if (!purpose) return
  return purpose.length > 190 ? purpose.slice(0, 187) + '…' : purpose
}

const ignore =
  /(?:^|\/)(?:node_modules|vendor|third[_-]?party|vendored|dist|out|build|coverage|generated|target|examples?|fixtures?|mocks?|demo|public\/assets|\.next|\.venv|venv|__pycache__|site-packages|bootstrap[^/]*)(?:\/|$)|(?:\.min|\.bundle|\.generated|\.g|\.pb|\.d)\.[^.]+$/i
const implementation =
  /\.(?:py|js|jsx|mjs|cjs|ts|tsx|vue|svelte|go|rs|java|kt|swift|rb|php|cs|c|cpp|cc|dart|scala|lua|sh|ps1|ex|exs|zig|m|r|clj)$/i
const spec = /(?:^|\/)(?:__tests__|tests?|specs?|e2e)\/|(?:^|\/)test[_-]|(?:^|[./_-])(?:spec|test)\.[^.]+$/i
const manifest =
  /(?:^|\/)(?:package\.json|pyproject\.toml|requirements\.txt|setup\.py|pom\.xml|build\.gradle(?:\.kts)?|go\.mod|Cargo\.toml|composer\.json|Gemfile|pubspec\.yaml|manifest\.webmanifest|[^/]+\.csproj)$/
const operations =
  /(?:^|\/)(?:Dockerfile(?:\.\w+)?|(?:docker-)?compose\.ya?ml|\.github\/workflows\/[^/]+\.ya?ml|\.gitlab-ci\.yml)$/i
const supportingDocs = /^(?:docs?\/.+|DEPLOY|ARCHITECTURE|DESIGN|IMPLEMENTATION[^/]*)\.(?:md|rst)$/i

export function assessFiles(entries) {
  const files = entries.filter(
    (e) =>
      e.type === 'blob' &&
      typeof e.path === 'string' &&
      e.mode !== '120000' &&
      Number.isSafeInteger(e.size) &&
      e.size > 0 &&
      !ignore.test(e.path),
  )
  const code = files.filter(
    (e) =>
      implementation.test(e.path) &&
      e.size >= 150 &&
      e.size < 500000 &&
      !/(?:^|\/)(?:scripts\/(?:build|deploy)|setup|[^/]+\.config|config|__init__)\.[^/]+$/i.test(e.path),
  )
  const impl = code.filter((e) => !spec.test(e.path))
  const tests =
    code.length -
    impl.length +
    files.filter((e) => /^tests?\/(?:self-check|runner|index)\.html$/i.test(e.path) && e.size >= 500).length
  const bytes = impl.reduce((sum, e) => sum + e.size, 0)
  const has = (pattern, min) => files.some((e) => e.size >= min && pattern.test(e.path))
  const packaging = has(manifest, 40)
  const delivery = has(operations, 100)
  const docs = has(supportingDocs, 450)
  const signals = [tests > 0, packaging, delivery, docs].filter(Boolean).length
  const substantial = (impl.length >= 3 && bytes >= 3000) || (impl.length >= 1 && bytes >= 8000 && tests > 0)
  if (!substantial || signals < 2 || (!tests && !delivery && !docs)) return
  return { modules: impl.length, tests, packaging, delivery, docs }
}

// These nodes appear only when an accepted project actually uses them.
const languages = new Map(
  [
    ['Go', 'go', 'https://go.dev/'],
    ['Rust', 'rust', 'https://www.rust-lang.org/'],
    ['Kotlin', 'kotlin', 'https://kotlinlang.org/'],
    ['Swift', 'swift', 'https://www.swift.org/'],
    ['C', 'c', 'https://en.cppreference.com/w/c'],
    ['C++', 'cpp', 'https://isocpp.org/'],
    ['C#', 'csharp', 'https://dotnet.microsoft.com/languages/csharp'],
    ['Ruby', 'ruby', 'https://www.ruby-lang.org/'],
    ['PHP', 'php', 'https://www.php.net/'],
    ['Dart', 'dart', 'https://dart.dev/'],
    ['Shell', 'shell', 'https://www.gnu.org/software/bash/'],
    ['PowerShell', 'powershell', 'https://github.com/PowerShell/PowerShell'],
    ['HTML', 'html', 'https://developer.mozilla.org/docs/Web/HTML'],
    ['Svelte', 'svelte', 'https://svelte.dev/'],
    ['Scala', 'scala', 'https://www.scala-lang.org/'],
    ['Lua', 'lua', 'https://www.lua.org/'],
    ['R', 'r', 'https://www.r-project.org/'],
    ['Elixir', 'elixir', 'https://elixir-lang.org/'],
    ['Zig', 'zig', 'https://ziglang.org/'],
  ].map(([title, id, url]) => [
    title,
    {
      id,
      title,
      url,
      kind: 'tech',
      group: 'tech',
      problem: 'GitHub 标注的主要开发语言。|Primary language reported by GitHub.',
    },
  ]),
)
const knownTools = new Set(tech.map((t) => t.id))
const git = {
  id: 'git',
  title: 'Git',
  kind: 'tech',
  group: 'tech',
  url: 'https://git-scm.com/',
  problem: '记录项目的版本与变更。|Version history for a project.',
}
// Repo IDs anchor these hand-written notes to the original projects.
const notes = new Map([
  [
    1273057123,
    {
      name: 'myagentstudy',
      language: 'Python',
      category: '智能体实验|Agent experiments',
      text: '比较 ReAct、计划执行和反思三种方式如何拆解任务和调用工具。|Compare ReAct, plan-and-solve and reflection loops for tool use.',
      path: 'ReAct.py',
    },
  ],
  [
    1225535557,
    {
      name: 'health',
      language: 'HTML',
      category: '健康管理页面|Nutrition dashboard',
      text: '用 HTML 和 JavaScript 组织饮食记录、健康目标和数据分析页面。|A collection of pages for food logs, health goals and analysis.',
      path: 'index.html',
      extra: 'js',
    },
  ],
  [
    965364583,
    {
      name: 'first',
      language: 'Python',
      category: '机器学习实验|Machine learning experiments',
      text: '探索姿态数据预处理、样本增强与 VAE-GAN 模型训练。|Experiments in pose data preparation, sample augmentation and VAE-GAN training.',
      path: 'README_CSV_DATA.md',
    },
  ],
])
function toolsFor(repo, files, loaded) {
  const ids = new Set()
  const add = (id) => ids.add(id)
  if (languages.has(repo.language)) add(languages.get(repo.language).id)
  else mapTools([normalized(repo.language)]).forEach(add)
  const bySuffix = { py: 'python', ts: 'ts', tsx: 'ts', vue: 'vue', java: 'java' }
  for (const f of files) {
    if (f.type !== 'blob' || ignore.test(f.path) || spec.test(f.path)) continue
    const suffix = f.path.split('.').at(-1)
    if (Object.hasOwn(bySuffix, suffix)) add(bySuffix[suffix])
    if (/^\.github\/workflows\/.+\.ya?ml$/.test(f.path)) add('actions')
    if (/(?:^|\/)(?:Dockerfile|docker-compose.ya?ml)$/.test(f.path)) add('docker')
  }
  for (const [path, body] of loaded) {
    if (!body) continue
    try {
      manifestTools(path, body).forEach(add)
    } catch {
      /* Ignore invalid dependency declarations. */
    }
  }
  return [...ids].slice(0, 10)
}

async function repositoryTree(repo, fetcher) {
  const treeText = await readPublic(
    api + 'repos/' + repo.full_name + '/git/trees/HEAD?recursive=1',
    fetcher,
    2500000,
  )
  try {
    const result = JSON.parse(treeText)
    if (result?.truncated === false && Array.isArray(result.tree)) return result.tree
  } catch {
    /* A separate REST quota applies to trees. */
  }
}
function manifestPaths(tree) {
  return tree
    .filter(
      (e) =>
        e.type === 'blob' &&
        e.mode !== '120000' &&
        e.size < 262144 &&
        !ignore.test(e.path) &&
        /^(?:[\w-]+\/){0,3}(?:package\.json|requirements\.txt|pom\.xml)$/.test(e.path),
    )
    .map((e) => e.path)
    .sort((a, b) => a.length - b.length)
}
async function inspect(repo, fetcher) {
  if (exercise(repo)) return null
  const base = 'https://raw.githubusercontent.com/' + repo.full_name + '/HEAD/'
  const raw = (path) => readPublic(base + path, fetcher)
  let readme = await raw('README.md')
  if (readme === undefined) return
  let purpose = readme && documentation(readme, repo.description)
  if (readme !== null && !purpose) return null
  if (readme === null && notes.has(repo.id)) return null
  let tree = await repositoryTree(repo, fetcher)
  if (readme === null) {
    if (!tree) return
    const alt = tree.find(
      (e) => e.type === 'blob' && /^(?:docs\/|\.github\/)?readme(?:\.(?:md|markdown|rst))?$/i.test(e.path),
    )
    if (!alt) return null
    readme = await raw(alt.path)
    if (!readme) return
    purpose = documentation(readme, repo.description)
    if (!purpose) return null
  }
  const loaded = new Map()
  async function load(paths) {
    await Promise.all(
      paths.map(async (path) => {
        const body = await raw(path)
        if (body) loaded.set(path, body)
      }),
    )
  }
  // When tree metadata is unavailable, require independent files at known
  // locations. Never trust a README's claims or follow links inside it.
  if (!tree) {
    const paths = {
      Python: [
        'pyproject.toml',
        'requirements.txt',
        'main.py',
        'app.py',
        'src/main.py',
        'tests/test_main.py',
      ],
      JavaScript: [
        'package.json',
        'src/index.js',
        'src/app.js',
        'index.js',
        'server.js',
        'test/index.test.js',
      ],
      TypeScript: [
        'package.json',
        'src/index.ts',
        'src/main.ts',
        'src/App.tsx',
        'src/app.ts',
        'src/index.test.ts',
      ],
      Go: ['go.mod', 'main.go', 'server.go', 'handler.go', 'main_test.go'],
      Rust: ['Cargo.toml', 'src/main.rs', 'src/lib.rs', 'src/config.rs', 'tests/integration.rs'],
    }
    if (!Object.hasOwn(paths, repo.language)) return
    await load([...paths[repo.language], 'Dockerfile', 'compose.yml'])
    tree = [...loaded].map(([path, body]) => ({ type: 'blob', path, size: body.length }))
    if (!assessFiles(tree)) return
  } else {
    if (!assessFiles(tree)) return null
    await load(manifestPaths(tree).slice(0, 3))
  }
  const evidence = assessFiles(tree)
  const tools = toolsFor(repo, tree, loaded)
  if (!tools.length) return
  return { purpose, tools, ...evidence }
}

async function listRepos(fetcher, search) {
  const query = search
    ? 'search/repositories?q=user%3A' +
      account +
      '+is%3Apublic+fork%3Afalse+archived%3Afalse&sort=updated&order=desc'
    : 'users/' + account + '/repos?type=owner&sort=pushed&direction=desc'
  const repos = []
  for (let page = 1; page <= 10; page++) {
    let result
    try {
      result = JSON.parse(await readPublic(api + query + '&per_page=100&page=' + page, fetcher, 1600000))
    } catch {
      return
    }
    const items = search ? result?.items : result
    if (!Array.isArray(items) || result.incomplete_results) return
    repos.push(...items)
    if (items.length < 100 || (search && repos.length >= result.total_count)) return repos
  }
  return repos
}

function validReport(report, repo) {
  const extra = languages.get(repo.language)?.id
  return (
    report &&
    typeof report.purpose === 'string' &&
    report.purpose.length <= 200 &&
    Number.isSafeInteger(report.modules) &&
    report.modules > 0 &&
    Number.isSafeInteger(report.tests) &&
    report.tests >= 0 &&
    Array.isArray(report.tools) &&
    report.tools.length > 0 &&
    report.tools.length <= 10 &&
    report.tools.every((t) => knownTools.has(t) || (extra && t === extra))
  )
}
function key(r) {
  return [r.id, r.name, r.pushed_at, r.updated_at].join('/')
}

export async function discover(fetcher = fetch, cache) {
  const repos = (await listRepos(fetcher, true)) ?? (await listRepos(fetcher, false))
  if (!repos) {
    // Only these already published examples are part of the offline atlas.
    // A successful listing always takes precedence, including an empty one.
    const matches = [...notes].map(([id, { name, language }]) => ({
      repo: {
        id,
        name,
        language,
        full_name: account + '/' + name,
        owner: { login: account, id: 162299059 },
        visibility: 'public',
        fork: false,
        private: false,
      },
      report: null,
    }))
    return { available: false, matches }
  }
  const source = doshSource(repos, fetcher)
  const candidates = [...new Map(repos.filter(candidate).map((r) => [r.id, r])).values()].sort((a, b) =>
    String(b.pushed_at).localeCompare(String(a.pushed_at)),
  )
  const now = Date.now()
  let previous
  try {
    previous = JSON.parse(cache?.getItem(cacheKey))
  } catch {
    /* Storage may be disabled. */
  }
  const records = {},
    queue = []
  for (const repo of candidates) {
    const id = key(repo),
      prior = previous?.[id]
    if (prior?.expires > now && (prior.report === null || validReport(prior.report, repo)))
      records[id] = prior
    else queue.push(repo)
  }
  const limit = 10
  const pending = queue.slice(0, limit)
  let skipped = Math.max(0, queue.length - limit)
  async function worker() {
    while (pending.length) {
      const repo = pending.shift()
      let report
      try {
        report = await inspect(repo, fetcher)
      } catch {
        /* Retry incomplete candidates later. */
      }
      if (report === undefined) skipped++
      records[key(repo)] = {
        report: report ?? null,
        expires: now + (report === undefined ? 5 * 60000 : 86400000),
      }
      if (report === undefined) records[key(repo)].incomplete = true
    }
  }
  await Promise.all([worker(), worker()])
  try {
    cache?.setItem(cacheKey, JSON.stringify(records))
  } catch {
    /* Rendering does not require storage. */
  }
  const matches = []
  for (const repo of candidates) {
    const entry = records[key(repo)]
    matches.push({ repo, report: entry?.report ?? null })
  }
  return {
    available: true,
    dosh: await source,
    matches,
    partial: skipped > 0 || Object.values(records).some((r) => r.incomplete),
  }
}

function addNode(item, collection) {
  collection.push(item)
  all.push(item)
  byId.set(item.id, item)
}

export function registerProjects(matches) {
  const added = []
  for (const { repo, report } of matches) {
    if (!candidate(repo)) continue
    const id = 'repo-' + repo.name.toLowerCase()
    if (byId.has(id)) continue
    const language = languages.get(repo.language)
    const lab = exercise(repo) || !validReport(report, repo)
    const note = notes.get(repo.id)
    const tools = lab ? toolsFor(repo, [], []) : [...report.tools]
    if (lab && note?.extra && !tools.includes(note.extra)) tools.push(note.extra)
    if (!tools.length) tools.push('git')
    if (tools.includes('git') && !byId.has('git')) addNode(git, tech)
    if (language && tools.includes(language.id) && !byId.has(language.id)) addNode(language, tech)
    const evidence = lab
      ? []
      : [
          report.modules + ' 个实现文件|' + report.modules + ' implementation files',
          report.tests && report.tests + ' 个测试文件|' + report.tests + ' test files',
          report.packaging && '项目清单|Project manifest',
          report.delivery && '构建或部署配置|Build or deployment configuration',
          report.docs && '项目文档|Project documentation',
        ].filter(Boolean)
    const url = owner + repo.name
    const project = {
      id,
      title: repo.name,
      kind: 'project',
      group: lab ? 'lab' : 'discovered',
      icon: lab ? 'code' : 'git',
      category: lab ? note?.category || '实验室|Lab' : '公开仓库|Public repository',
      stage: '自动收录|Automatically added',
      summary: lab ? (note ? '' : normalized(repo.description).slice(0, 190)) : report.purpose,
      problem: lab
        ? note?.text ||
          '浏览仓库，查看实现和最近的更新。|Explore the source and recent changes in the repository.'
        : '',
      evidence,
      tech: tools,
      repo: url,
      sources: lab
        ? note
          ? [{ name: '项目文件|Project file', url: url + '/blob/HEAD/' + note.path }]
          : []
        : [{ name: '使用说明|README', url: url + '#readme' }],
    }
    addNode(project, projects)
    added.push(project)
  }
  return added
}
