import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
const mime = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.css': 'text/css',
  '.txt': 'text/plain',
}
const port = Number(process.env.PORT || 4176)
createServer(async (req, res) => {
  let name = new URL(req.url, 'http://localhost').pathname.split('/').at(-1) || 'index.html'
  if (!/^[a-zA-Z0-9_-]+\.(js|html|css|svg|txt|webp|woff2)$/.test(name)) {
    res.writeHead(404).end()
    return
  }
  try {
    const body = await readFile('dist/' + name)
    res
      .writeHead(200, {
        'Content-Type': mime[extname(name)] + (mime[extname(name)].startsWith('text/') ? '; charset=utf-8' : ''),
        'Cache-Control': 'no-store',
      })
      .end(body)
  } catch {
    res.writeHead(404).end()
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/'))
