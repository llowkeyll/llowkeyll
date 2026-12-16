import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
async function preview() {
  const readme = await readFile(new URL('README.md', root), 'utf8')
  const theme = (mode) =>
    readme.replace(/<source[^>]+>/g, '').replaceAll('-light.svg', '-' + mode + '.svg')
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>George · GitHub README preview</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#20212a;font:14px system-ui}
nav{position:sticky;top:0;padding:16px;text-align:center;background:#20212a}
nav a{color:white;padding:12px}section{padding:32px 0;scroll-margin:48px}
#light{background:white}#dark{background:#0d1117}
main{max-width:896px;padding:0 16px;margin:auto}p{margin:0 0 16px;line-height:0}
img{vertical-align:top}picture{display:contents}
</style><nav><a href="#light">Light</a><a href="#dark">Dark</a></nav>
${['light', 'dark'].map((m) => '<section id="' + m + '"><main>' + theme(m) + '</main></section>').join('')}</html>`
}
createServer(async (req, res) => {
  try {
    const path = req.url.split('?')[0]
    if (path === '/') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end(await preview())
    } else if (/^\/profile\/cards\/[a-z0-9-]+\.svg$/.test(path)) {
      res.setHeader('Content-Type', 'image/svg+xml')
      res.end(await readFile(new URL(path.slice(1), root)))
    } else res.writeHead(404).end()
  } catch {
    res.writeHead(500).end()
  }
}).listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173/'))
