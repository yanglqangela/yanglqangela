import test from 'node:test'
import assert from 'node:assert/strict'
import { assessFiles, candidate, discover, registerProjects } from './discovery.js'
import { projects, byId, projectsUsing, related } from './data.js'
import { graphFor, search } from './model.js'

const repo = (id, name, fields = {}) => ({
  id,
  name,
  full_name: 'yanglqangela/' + name,
  owner: { login: 'yanglqangela', id: 162299059 },
  language: 'Python',
  fork: false,
  private: false,
  visibility: 'public',
  size: 78,
  stargazers_count: 0,
  pushed_at: '2026-11-01T10:00:00Z',
  ...fields,
})
const file = (path, size = 1400) => ({ type: 'blob', path, size })
test('DO&SH stays a single case with a portfolio relationship until verified original source appears', async () => {
  assert.ok(related('dosh').find((r) => r.project.id === 'radar' && r.label.includes('作品集')))
  assert.ok(related('radar').some((r) => r.project.id === 'dosh'))
  for (const name of ['DO-SH', 'dosh-global', 'DO_SH_Global', 'dosh']) {
    const r = repo(62, name, { language: 'TypeScript' })
    const scan = async (item) =>
      discover((u, o) =>
        u.endsWith('package.json')
          ? Response.json({ dependencies: { next: '15', react: '19' } })
          : respond([item], [file('site/package.json')])(u, o),
      )
    const record = await scan(r)
    assert.equal(record.matches.length, 0)
    assert.equal(record.dosh.url, 'https://github.com/yanglqangela/' + name)
    assert.ok(record.dosh.tools.includes('next'))
    for (const extra of [{ fork: true }, { private: true }, { size: 0 }, { archived: true }]) {
      const hidden = await scan({ ...r, ...extra })
      assert.equal(hidden.matches.length, 0)
      assert.equal(hidden.dosh, undefined)
    }
  }
  const custom = await discover(respond([repo(85, 'brand-site', { topics: ['atlas-dosh'] })]))
  assert.ok(custom.dosh.url.endsWith('/brand-site'))
  const ambiguous = await discover(respond([repo(86, 'do-sh'), repo(87, 'do_sh')]))
  assert.equal(ambiguous.dosh, undefined)
  assert.equal((await discover(respond([repo(88, 'job-radar')]))).dosh, undefined)
})
test('the overseas site can attach mixed nested manifests only after public verification', async () => {
  const site = repo(91, 'DO-SH-overseas-website-GEO', { language: 'TypeScript' })
  const fixture = respond(
    [site],
    [
      file('web_store/package.json'),
      file('api/requirements.txt'),
      file('vendor/node_modules/old/package.json'),
    ],
  )
  const record = await discover((u, o) =>
    u.endsWith('/web_store/package.json')
      ? Response.json({ dependencies: { next: '14', react: '18' } })
      : fixture(u, o),
  )
  assert.equal(record.matches.length, 0)
  assert.ok(record.dosh.url.endsWith(site.name))
  for (const t of ['next', 'react', 'python', 'fastapi']) assert.ok(record.dosh.tools.includes(t))
  const hidden = await discover(respond([{ ...site, private: true, visibility: 'private' }]))
  assert.equal(hidden.dosh, undefined)
  assert.equal(hidden.matches.length, 0)
})
const tree = [
  'src/api.py',
  'src/models.py',
  'src/export.py',
  'tests/test_models.py',
  'requirements.txt',
  'Dockerfile',
].map((p) => file(p))
const readme = [
  '# Ledger',
  'Track purchase orders from approval to delivery and see which invoices still need a signature.',
  '## Usage',
  'Install the dependencies and run the service. Register your first supplier and import a new batch of approved orders from a spreadsheet.',
  '## Reports',
  'An administrator can reconcile payments, view changes by date, and download a statement for the selected period. Missing values are highlighted before data is imported. Each exported record also lists the source order and its approval history.',
].join('\n')
const respond =
  (items, entries = tree, doc = readme) =>
  async (url, opts) => {
    if (opts.credentials !== 'omit' || opts.redirect !== 'error' || opts.headers)
      throw Error('Unexpected credentials')
    if (url.includes('/search/repositories?')) return Response.json({ items, total_count: items.length })
    if (url.includes('/git/trees/')) return Response.json({ tree: entries, truncated: false })
    if (url.endsWith('/README.md')) return new Response(doc)
    if (url.endsWith('/requirements.txt')) return new Response('fastapi>=0.1\nsqlalchemy==2\n')
    return new Response('missing', { status: 404 })
  }
test('only owner-controlled public originals enter the evaluation, even with stars', () => {
  const r = repo(41, 'ledger')
  assert.ok(candidate(r))
  for (const bad of [
    { fork: true },
    { fork: undefined },
    { owner: { login: 'yanglqangela', id: 11 } },
    { private: true },
    { visibility: 'private' },
    { archived: true },
    { disabled: true },
    { is_template: true },
    { mirror_url: 'example' },
    { full_name: 'other/ledger' },
    { size: 0 },
    { topics: ['atlas-hide'] },
  ])
    assert.equal(candidate({ ...r, ...bad, stargazers_count: 99000 }), false)
  for (const name of [
    '.github',
    'yanglqangela',
    'kb-agent',
    'AGENT',
    'job-radar',
    'pawlog',
    '..',
    'x/y',
    '<img>',
  ])
    assert.equal(candidate(repo(1, name)), false)
})
test('volume without original code or independent engineering evidence does not qualify', () => {
  for (const paths of [
    ['dist/main.js', 'vendor/a.js', 'vendor/b.js', 'demo/code.py'],
    ['video.mov', 'slide.png', 'data.txt', 'npm/package-lock.json'],
    ['app.js', 'icon.min.js', 'sprite.generated.js'],
  ]) {
    assert.equal(
      assessFiles([...paths.map((p) => file(p, 350000)), file('package.json'), file('Dockerfile')]),
      undefined,
    )
  }
  assert.equal(assessFiles(tree.slice(0, 3)), undefined)
  assert.ok(assessFiles([file('tool.py', 8100), file('tests/test_tool.py'), file('pyproject.toml')]))
  assert.ok(assessFiles([...tree.slice(0, 3), file('tests/self-check.html'), file('manifest.webmanifest')]))
})
test('substantive new work qualifies without stars, while study projects stay small and forks are never read', async () => {
  const originals = [
    repo(20, 'ledger'),
    repo(21, 'agent-study'),
    repo(22, 'wallet', { description: '学习过程中的练习项目' }),
    repo(23, 'old-fork', { fork: true }),
  ]
  const requested = []
  const r = await discover((u, o) => {
    requested.push(u)
    return respond(originals)(u, o)
  })
  assert.deepEqual(
    r.matches.map((v) => v.repo.id),
    [20, 21, 22],
  )
  const [product, ...lab] = r.matches
  assert.equal(product.report.modules, 3)
  assert.equal(product.report.tests, 1)
  assert.ok(product.report.tools.includes('fastapi'))
  assert.ok(lab.every((v) => !v.report))
  assert.ok(!requested.some((u) => /old-fork|agent-study|wallet/.test(u)))
  for (const text of ['# -', readme.replace('Ledger', 'Tutorial'), readme.replace('Ledger', 'Hello World')]) {
    assert.equal((await discover(respond([originals[0]], tree, text))).matches[0].report, null)
  }
})
test('a new push or metadata update invalidates cached analysis, and a fork is never restored', async () => {
  const r = repo(51, 'warehouse')
  let save = '',
    reads = 0
  const cache = {
    getItem: () => save,
    setItem: (k, v) => {
      save = v
    },
  }
  let corpus = tree.slice(0, 1)
  const run = () =>
    discover((u, o) => {
      if (u.endsWith('README.md')) reads++
      return respond([r], corpus)(u, o)
    }, cache)
  assert.equal((await run()).matches[0].report, null)
  corpus = tree
  assert.equal((await run()).matches[0].report, null)
  assert.equal(reads, 1)
  r.pushed_at = '2026-11-01T10:30:00Z'
  assert.ok((await run()).matches[0].report)
  assert.equal(reads, 2)
  r.updated_at = '2026-11-01T11:00:00Z'
  assert.ok((await run()).matches[0].report)
  assert.equal(reads, 3)
  r.fork = true
  assert.deepEqual((await run()).matches, [])
})
test('a GitHub search failure falls back to the owner list with the same eligibility checks', async () => {
  const items = [repo(86, 'supplies'), repo(87, 'replica', { fork: true })]
  const r = await discover((url, o) => {
    if (url.includes('/search/')) return new Response('', { status: 403 })
    if (url.includes('/users/')) return Response.json(items)
    return respond(items)(url, o)
  })
  assert.deepEqual(
    r.matches.map((v) => v.repo.id),
    [86],
  )
  assert.ok(r.matches[0].report)
  const none = await discover(respond([]))
  assert.deepEqual(none.matches, [])
  const fallback = await discover(async () => {
    throw Error('offline')
  })
  assert.equal(fallback.available, false)
  assert.deepEqual(
    fallback.matches.map((v) => v.repo.name),
    ['myagentstudy', 'health', 'first'],
  )
})
test('an unavailable tree needs independent files for normal-sized inclusion', async () => {
  const items = [repo(37, 'tax-service')]
  const fetcher = (url, o) => {
    if (url.includes('/git/trees/')) return new Response('', { status: 403 })
    if (/\/(main\.py|app\.py|test_main\.py|Dockerfile)$/.test(url)) return new Response('x'.repeat(1600))
    return respond(items)(url, o)
  }
  assert.ok((await discover(fetcher)).matches[0].report)
  assert.equal(
    (
      await discover((url, o) =>
        url.endsWith('/README.md') || url.includes('/search/')
          ? respond(items)(url, o)
          : new Response('', { status: 403 }),
      )
    ).matches[0].report,
    null,
  )
})
test('the Lab, overview, stack, search, direct links and reverse lookup share the same nodes', async () => {
  const items = [
    repo(1, 'ledger'),
    repo(2, 'agent-study'),
    repo(3, 'ignored', { fork: true }),
    repo(4, 'learn-go', { language: 'Go' }),
    repo(5, 'study-notes', { language: null }),
  ]
  const r = await discover(respond(items))
  const [project, small, go, notes] = registerProjects(r.matches)
  assert.equal(project.group, 'discovered')
  assert.equal(small.group, 'lab')
  assert.ok(search('purchase').includes(project))
  assert.ok(search('agent-study').includes(small))
  assert.ok(projectsUsing('fastapi').includes(project))
  assert.equal(byId.has('repo-ignored'), false)
  assert.ok(go.tech.includes('go') && notes.tech.includes('git'))
  assert.equal(registerProjects(r.matches).length, 0)
  for (const compact of [false, true]) {
    const home = graphFor({ mode: 'map', focus: 'docqa' }, compact)
    const find = (p) => home.nodes.find((n) => n.id === p.id)
    assert.ok(find(small).radius < find(project).radius)
    const selected = graphFor({ mode: 'map', focus: go.id, group: 'lab' }, compact)
    assert.ok(selected.nodes.find((n) => n.id === go.id).radius > find(go).radius)
    assert.ok(!selected.nodes.some((n) => n.id === project.id))
    const reverse = graphFor({ mode: 'stack', focus: 'go' }, compact)
    assert.ok(reverse.links.some((l) => l.source === go.id && l.target === 'go'))
    for (const g of [home, selected, reverse]) {
      assert.equal(g.nodes.length, new Set(g.nodes.map((n) => n.id)).size)
      for (const n of g.nodes) {
        assert.ok(n.anchor.every(Number.isFinite))
        assert.ok(
          g.links.some((e) => e.source === n.id || e.target === n.id),
          n.id,
        )
      }
    }
  }
  assert.equal(projects.length, 15)
})
test('all additional projects stay reachable when only a subset fits in the overview', async () => {
  const items = Array.from({ length: 12 }, (_, k) => repo(1000 + k, 'study-' + k))
  const fresh = registerProjects((await discover(respond(items))).matches)
  assert.equal(fresh.length, 12)
  for (const item of fresh)
    for (const group of ['lab', 'all'])
      for (const compact of [true, false]) {
        const g = graphFor({ mode: 'map', focus: item.id, group }, compact)
        assert.equal(g.nodes.find((n) => n.focus).id, item.id)
        assert.ok(g.links.some((l) => l.source === item.id))
      }
})
