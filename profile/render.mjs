import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import * as icons from 'simple-icons'
import subset from 'subset-font'
import { XMLValidator } from 'fast-xml-parser'
import { sampleData, shares, streaks } from './metrics.mjs'
import { lit } from './pixels.mjs'

const local = (p) => new URL(p, import.meta.url)
const json = async (p) => JSON.parse(await readFile(local(p)))
const cfg = await json('config.json')
const data = await json('data/github.json').catch((e) => {
  if (e.code !== 'ENOENT') throw e
  return sampleData()
})
if (!data.sample && data.username !== cfg.username)
  throw Error('Refresh data for the configured username')
const photo = sharp(await readFile(local(cfg.photo)))
if (cfg.crop) photo.extract(cfg.crop)
const pixels = await photo.resize(40, 40).greyscale().raw().toBuffer()
const font = await readFile(
  new URL(import.meta.resolve('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff')),
)
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('')
const names = Object.values(icons)
const aliases = { SQL: 'postgresql', Actions: 'githubactions' }
function logo(name, x, y, size, color) {
  const slug =
    aliases[name] ??
    name
      .toLowerCase()
      .replaceAll('.', 'dot')
      .replace(/[^a-z0-9]/g, '')
  const icon = names.find((i) => i.slug === slug)
  const line =
    {
      LinkedIn: 'M3 9h3v12H3zM3 3h3v3H3zM10 21V9h3v2q8-6 8 4v6h-3v-6q0-6-5 0v6z',
      Email: 'M2 5h20v14H2z M2 6l10 8L22 6',
      Location: 'M12 22Q4 13 4 9a8 8 0 1 1 16 0q0 4-8 13z M10 7h4v4h-4z',
      Repo: 'M4 20V4h6l3 3h8v13zM4 10h17',
      Arrow: 'M5 19L19 5M6 5h13v13',
    }[name] ?? 'M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18'
  return `<path transform="translate(${x} ${y}) scale(${size / 24})" ${icon ? `fill="${color}" d="${icon.path}"` : `fill="none" stroke="${color}" stroke-width="2" d="${line}"`}/>`
}
const motion = `
@media (prefers-reduced-motion:no-preference){
.a{transform-box:fill-box;transform-origin:center;animation:pop 12s ease-out infinite backwards;animation-delay:var(--d)}
.flip{animation-name:flip}.drop{animation-name:drop}.shine{animation-name:shine}.late{animation-name:late}
}
@keyframes pop{0%,96%,100%{opacity:0;transform:scale(.15)}3%,91%{opacity:1;transform:scale(1)}}
@keyframes flip{0%,96%,100%{opacity:0;transform:perspective(400px) rotateY(90deg)}5%,91%{opacity:1;transform:perspective(400px) rotateY(0deg)}}
@keyframes drop{0%,96%,100%{opacity:0;transform:translateY(-36px)}3%,91%{opacity:1;transform:translateY(0)}}
@keyframes shine{0%,92%,100%{fill:var(--noise,var(--off))}3%,8%,17%,88%{fill:var(--lit)}12%{fill:var(--glow);filter:drop-shadow(0 0 5px var(--glow))}}
@keyframes late{0%,12%,96%,100%{opacity:0}15%,91%{opacity:1}}
`
function anim(delay, kind = '') {
  return ` class="a ${kind}" style="--d:${Math.round(delay)}ms"`
}
const group = (s, d, k) => `<g${anim(d, k)}>${s}</g>`
const box = (x, y, w, h, fill, r = 4, stroke = 'none', extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"${extra}/>`
const sq = (x, y, s, color, d, k) =>
  box(x, y, s, s, color, Math.min(3, s * 0.18), 'none', d == null ? '' : anim(d, k))
const themes = {
  light: [
    '#FAF7FF',
    '#DFD5F1',
    '#1D102F',
    '#69587F',
    ['#EDE6F7', '#D8BFFA', '#B48AF3', '#8139DF', '#51159F'],
    ['#300957', '#4C158F', '#7029C1', '#9852E5', '#B888F3', '#D4B7FA', '#E6D9FB'],
  ],
  dark: [
    '#100B1B',
    '#302241',
    '#FAF6FF',
    '#B6A3CF',
    ['#241733', '#442369', '#7033AF', '#A35AF6', '#D3A1FF'],
    ['#24103F', '#441770', '#6525A1', '#903AE3', '#B46BFF', '#D7ABFF', '#F5E5FF'],
  ],
}
const cards = new Map()
await mkdir(local('cards/'), { recursive: true })
for (const [mode, [bg, border, ink, muted, q, tones]] of Object.entries(themes)) {
  const accent = mode === 'light' ? q[3] : q[4]
  const text = (x, y, str, size = 23, color = ink, align = 'start', max = 1280) =>
    `<text x="${x}" y="${y}" font-size="${Math.min(size, Math.floor(max / (0.601 * String(str).length)))}" fill="${color}" text-anchor="${align}">${esc(str)}</text>`
  const heading = (title, cmd, w = 1280) =>
    range(9, (i) =>
      sq(
        36 + (i % 3) * 10,
        33 + Math.floor(i / 3) * 10,
        8,
        q[1 + (((i % 3) + Math.floor(i / 3)) % 4)],
        i * 45,
      ),
    ) +
    text(82, 57, title, 30) +
    text(w - 36, 55, cmd, 19, muted, 'end')
  const sample = data.sample ? 'Sample data' : ''
  async function card(id, w, h, alt, body, href) {
    const chars = [...body.matchAll(/<text [^>]+>(.*?)<\/text>/g)]
      .map((m) => m[1])
      .join('')
      .replaceAll('&amp;', '&')
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&quot;', '"')
    const embedded = chars
      ? await subset(font, [...new Set(chars)].join(''), { targetFormat: 'woff2' })
      : null
    const css = embedded
      ? `@font-face{font-family:JB;src:url(data:font/woff2;base64,${embedded.toString('base64')}) format('woff2')}text{font-family:JB,monospace;font-variant-ligatures:none}`
      : ''
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="--off:${q[0]};--lit:${accent};--glow:${mode === 'dark' ? '#fff' : q[2]}">
<title>${esc(alt)}</title><style>${css}${motion}</style>
${box(1, 1, w - 2, h - 2, bg, 22, border, ' stroke-width="2"')}
${body}</svg>\n`
    const valid = XMLValidator.validate(svg)
    if (valid !== true) throw Error(id + ': ' + valid.err.msg)
    await writeFile(local('cards/' + id + '-' + mode + '.svg'), svg)
    cards.set(id, { w, alt, href })
  }

  const name = cfg.name.toUpperCase()
  if (!/^[A-Z]{1,8}$/.test(name)) throw Error('Use 1–8 letters for the pixel name')
  const cols = Math.max(39, name.length * 6 + 3),
    step = Math.floor(816 / cols)
  const left = 830 - (cols * step) / 2
  await card(
    'header',
    1280,
    420,
    [cfg.name, cfg.role, cfg.location].join(' · '),
    range(1600, (i) => {
      const x = i % 40,
        y = Math.floor(i / 40),
        v = pixels[i]
      const tone = Math.max(0, Math.min(6, Math.floor((v - 10) / 26)))
      return sq(32 + x * 9, 31 + y * 9, 8, v >= cfg.emptyAbove ? q[0] : tones[tone], (x + y) * 12)
    }) +
      range(cols * 11, (i) => {
        const x = i % cols,
          y = Math.floor(i / cols)
        const on = lit(name, x - (cols - name.length * 6 + 1) / 2, y - 2)
        const noise = Math.abs(Math.sin(i * 37.47) * 12345) % 1
        const color = on ? accent : q[noise > 0.94 ? 2 : noise > 0.75 ? 1 : 0]
        const pixel = sq(
          left + x * step,
          151 + (y - 5.5) * step,
          step - 3,
          color,
          on ? 350 + (x * 1100) / cols : noise * 320,
          on ? 'shine' : '',
        )
        return on ? pixel.replace('--d:', '--noise:' + q[noise > 0.85 ? 1 : 0] + ';--d:') : pixel
      }) +
      group(text(left, 323, cfg.role, 34, ink, 'start', 810), 780) +
      group(
        logo('Location', left, 350, 25, accent) + text(left + 38, 371, cfg.location, 24, muted),
        970,
      ),
  )
  await card(
    'about',
    1280,
    108 + cfg.about.length * 59,
    'About · ' + cfg.about.map((a) => a.join(' — ')).join('. '),
    heading('About', 'git log --graph') +
      cfg.about
        .map(([msg, date], i) => {
          const y = 117 + i * 59,
            hash = createHash('sha1').update(msg).digest('hex').slice(0, 7)
          return (
            (i ? range(5, (j) => sq(47, y - 56 + j * 10, 6, q[2], (i - 1) * 330 + j * 62)) : '') +
            group(
              sq(41, y - 16, 18, i ? q[2] : accent) +
                text(82, y, hash, 22, accent) +
                (i ? '' : text(207, y, '(HEAD -> main)', 22, accent)) +
                text(i ? 207 : 412, y, msg, 23, ink, 'start', i ? 820 : 625) +
                text(1240, y, date, 21, muted, 'end'),
              i * 330,
            )
          )
        })
        .join(''),
  )
  await card(
    'stack',
    1280,
    108 + Math.ceil(cfg.stack.length / 8) * 151,
    'Stack · ' + cfg.stack.join(', '),
    heading('Stack', '~/toolbox') +
      cfg.stack
        .map((tool, i) => {
          const x = 36 + (i % 8) * 153,
            y = 86 + Math.floor(i / 8) * 151
          return group(
            box(x, y, 137, 137, q[0], 13) +
              logo(tool, x + 43, y + 24, 51, accent) +
              text(x + 68.5, y + 111, tool, 20, ink, 'middle', 126),
            i * 83,
            'flip',
          )
        })
        .join(''),
  )

  const metrics = [
    ['Commits', data.commits],
    ['PRs', data.prs],
    ['Issues', data.issues],
    ['Stars', data.stars],
    ['Repos', data.repos],
  ]
  const peak = Math.max(1, ...metrics.map(([, v]) => v))
  await card(
    'stats',
    630,
    390,
    sample + ' ' + metrics.map((a) => a.join(' ')).join(', '),
    heading('GitHub stats', sample, 630) +
      metrics
        .map(([label, v], i) => {
          const n = Math.ceil((10 * Math.log1p(v)) / Math.log1p(peak)),
            x = 83 + i * 116
          return (
            range(n, (j) =>
              range(4, (k) =>
                sq(
                  x - 41 + k * 21,
                  298 - j * 21,
                  18,
                  q[1 + Math.floor((3 * j) / n)],
                  i * 75 + j * 90 + k * 27,
                  'drop',
                ),
              ),
            ) +
            group(
              text(x, 303 - n * 21, v.toLocaleString('en-US'), 27, ink, 'middle', 108),
              i * 75 + n * 90,
            ) +
            text(x, 355, label, 21, muted, 'middle')
          )
        })
        .join(''),
  )
  const rows = shares(data.languages)
  const colors = [q[3], q[2], q[4], q[1], muted, ink]
  const cells = rows.flatMap((r, i) => Array(r.n).fill(colors[i]))
  await card(
    'languages',
    630,
    390,
    sample +
      ' Languages · ' +
      (rows.map((r) => r.name + ' ' + r.n + '%').join(', ') || 'No language data'),
    heading('Languages', sample, 630) +
      range(100, (i) =>
        sq(36 + (i % 10) * 26, 95 + Math.floor(i / 10) * 26, 23, cells[i] ?? q[0], i * 14),
      ) +
      (rows.length
        ? rows
            .map(({ name, n }, i) =>
              group(
                sq(329, 100 + i * 43, 17, colors[i]) +
                  text(359, 116 + i * 43, name, 21, ink, 'start', 168) +
                  text(594, 116 + i * 43, n + '%', 21, muted, 'end'),
                i * 161,
              ),
            )
            .join('')
        : text(325, 227, 'No language data', 21, muted)),
  )

  const { days } = data
  const { total, longest, current } = streaks(days)
  const month = (d) => new Date(d).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })
  const date = (d) => Number(d.slice(-2)) + ' ' + month(d)
  const span = (a) => (a.length ? [...new Set([date(a[0]), date(a.at(-1))])].join(' – ') : '—')
  const offset = new Date(days[0][0]).getUTCDay()
  const max = Math.max(1, ...days.map((d) => d[1]))
  const summary = [
    ['Contributions', total, span(days.map((d) => d[0]))],
    ['Current streak', current.length, span(current)],
    ['Longest streak', longest.length, span(longest)],
  ]
  await card(
    'streak',
    1280,
    356,
    sample + ' ' + summary.map((a) => a.join(' ')).join(', '),
    heading('Contribution streak', sample || days[0][0] + ' / ' + days.at(-1)[0]) +
      days
        .map(([d, v], i) => {
          const col = Math.floor((i + offset) / 7),
            x = 38 + col * 17,
            y = 136 + ((i + offset) % 7) * 17
          const index = longest.indexOf(d)
          return (
            (d.endsWith('-01') && col < 51 ? text(x, 116, month(d), 18, muted) : '') +
            sq(x, y, 14, q[v ? Math.ceil(4 * Math.sqrt(v / max)) : 0], i * 3) +
            (index < 0
              ? ''
              : group(box(x, y, 14, 14, q[4], 2, ink), (index * 1350) / longest.length, 'late'))
          )
        })
        .join('') +
      text(38, 303, 'Less', 18, muted) +
      range(5, (i) => sq(102 + 20 * i, 289, 15, q[i])) +
      text(215, 303, 'More', 18, muted) +
      box(971, 89, 2, 232, border) +
      summary
        .map(([label, n, dates], i) =>
          group(
            text(999, 110 + i * 82, label, 20) +
              text(1240, 111 + i * 82, n.toLocaleString('en-US'), 25, accent, 'end', 83) +
              text(999, 138 + i * 82, dates, 18, muted),
            i * 295,
          ),
        )
        .join(''),
  )

  await card('projects', 1280, 90, 'Featured projects', heading('Projects', '~/repositories'))
  for (const [i, p] of cfg.projects.entries()) {
    const lines = ['']
    for (const word of p.description.split(/\s+/)) {
      const next = (lines.at(-1) + ' ' + word).trim()
      if (next.length > 42) lines.push(word)
      else lines[lines.length - 1] = next
    }
    const size = Math.min(22, Math.floor(121 / lines.length))
    let x = 594
    await card(
      'project-' + (i + 1),
      630,
      256,
      [p.name, p.description, p.language, ...p.tags].join(' · '),
      group(
        logo('Repo', 32, 29, 32, accent) +
          text(80, 55, p.name, 28, ink, 'start', 450) +
          logo('Arrow', 570, 31, 26, accent),
        100,
      ) +
        lines
          .map((line, j) =>
            group(text(36, 100 + j * size * 1.4, line, size, muted, 'start', 558), 350 + j * 130),
          )
          .join('') +
        sq(36, 203, 16, q[3], 750) +
        text(63, 218, p.language, 20) +
        [...p.tags]
          .reverse()
          .map((tag, j) => {
            const w = tag.length * 11 + 24
            x -= w + 8
            return group(
              box(x, 192, w, 36, q[0], 7) + text(x + w / 2, 216, tag, 18, accent, 'middle'),
              920 - j * 140,
            )
          })
          .join(''),
      p.url,
    )
  }
  for (const [name, url] of Object.entries(cfg.links)) {
    await card(
      'link-' + name.toLowerCase(),
      294,
      92,
      name,
      group(logo(name, 26, 28, 36, accent), 50) +
        group(text(81, 55, name, 24), 270) +
        group(logo('Arrow', 243, 33, 25, muted), 550),
      url,
    )
  }
  await card(
    'footer',
    1280,
    100,
    'git push origin main — Everything up-to-date',
    text(35, 59, '$ git push origin main', 23) +
      range(29, (i) => sq(371 + i * 19, 42, 15, q[1 + Math.floor(i / 8)], i * 52)) +
      group(text(1242, 59, 'Everything up-to-date', 22, accent, 'end'), 100, 'late'),
  )
}
const rows = [
  ['header'],
  ['about'],
  ['stack'],
  ['stats', 'languages'],
  ['streak'],
  ['projects'],
  ['project-1', 'project-2'],
  ['project-3', 'project-4'],
  [...cards.keys()].filter((k) => k.startsWith('link-')),
  ['footer'],
]
function picture(id) {
  const { w, alt, href } = cards.get(id)
  const path = 'profile/cards/' + id
  const img = `<picture><source media="(prefers-color-scheme: dark)" srcset="${path}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="${path}-light.svg"><img width="${w === 1280 ? 100 : w === 630 ? 49 : 23}%" alt="${esc(alt.trim())}" src="${path}-light.svg"></picture>`
  return href ? `<a href="${esc(href)}">${img}</a>` : img
}
await writeFile(
  local('../README.md'),
  rows.map((row) => '<p align="center">\n' + row.map(picture).join(' ') + '\n</p>\n').join('\n'),
)
console.log(
  'Rendered and validated ' + cards.size * 2 + ' SVGs. ' + (data.sample ? 'Sample data' : 'GitHub data'),
)
