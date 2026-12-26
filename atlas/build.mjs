import { build } from 'esbuild'
import { readFile, writeFile, mkdir, copyFile, readdir, unlink } from 'node:fs/promises'
import { join } from 'node:path'
const outdir = 'dist'
await mkdir(outdir, { recursive: true })
for (const name of await readdir(outdir)) {
  if (/^(scene|chunk)-[A-Z0-9]{8}\.js(\.LEGAL\.txt)?$/.test(name)) await unlink(join(outdir, name))
}
const result = await build({
  entryPoints: ['app.js'],
  bundle: true,
  outdir,
  format: 'esm',
  splitting: true,
  target: 'es2022',
  minify: true,
  legalComments: 'linked',
  metafile: true,
})
for (const file of ['index.html', 'style.css', 'mark.svg', 'stars.svg', 'galaxy.webp'])
  await copyFile(file, join(outdir, file))
await writeFile(join(outdir, '.nojekyll'), '')
// Include licenses for bundled third-party modules, including their transitive dependencies.
const packages = new Set(
  Object.keys(result.metafile.inputs)
    .filter((file) => file.startsWith('node_modules/'))
    .map((file) =>
      file
        .split('/')
        .slice(0, file.startsWith('node_modules/@') ? 3 : 2)
        .join('/'),
    ),
)
const notices = []
for (const dir of [...packages].sort()) {
  const meta = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
  let content
  for (const filename of [
    'LICENSE',
    'LICENSE.txt',
    'LICENSE.md',
    'LICENSE-MIT',
    'LICENSE.MD',
    'license',
    'LICENSE-MIT.txt',
  ]) {
    try {
      content = await readFile(join(dir, filename), 'utf8')
      break
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  if (!content) throw new Error('Missing license for ' + dir)
  notices.push(meta.name + ' ' + meta.version + '\n' + content)
}
await writeFile(join(outdir, 'THIRD-PARTY.txt'), notices.join('\n\n--------------------\n\n'))
console.log('Built', Object.keys(result.metafile.outputs), 'with', notices.length, 'license notices.')
