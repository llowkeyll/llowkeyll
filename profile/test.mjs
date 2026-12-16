import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdtemp, copyFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { XMLValidator } from 'fast-xml-parser'
import { shares, streaks } from './metrics.mjs'

test('percentages use exactly 100 cells even with rounding or a long tail', () => {
  assert.deepEqual(shares({}), [])
  for (const length of [1, 3, 7, 23]) {
    const rows = shares(Object.fromEntries(Array.from({ length }, (_, i) => ['lang' + i, i + 1])))
    assert.equal(
      rows.reduce((s, r) => s + r.n, 0),
      100,
    )
    assert.ok(rows.length <= 6)
  }
})
test('today can be unfinished, but a missed day breaks a streak', () => {
  const days = [
    ['a', 1],
    ['b', 3],
    ['c', 0],
  ]
  assert.deepEqual(streaks(days), { total: 4, longest: ['a', 'b'], current: ['a', 'b'] })
  assert.deepEqual(streaks([...days, ['d', 2]]).current, ['d'])
  assert.deepEqual(streaks([...days, ['d', 0]]).current, [])
})
test('fetch paginates repositories and language sizes in isolation', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'cards-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  for (const file of ['config.json', 'fetch.mjs'])
    await copyFile(new URL(file, import.meta.url), join(dir, file))
  const previous = process.env.GITHUB_TOKEN
  process.env.GITHUB_TOKEN = 'fixture'
  t.after(() => {
    if (previous === undefined) delete process.env.GITHUB_TOKEN
    else process.env.GITHUB_TOKEN = previous
  })
  const pageInfo = (endCursor) => ({ hasNextPage: !!endCursor, endCursor })
  const languages = (size, next) => ({
    edges: [{ node: { name: 'Lua' }, size }],
    pageInfo: pageInfo(next),
  })
  const repos = (stars, size, next, after) => ({
    user: {
      repositories: {
        nodes: [{ id: 'repo', stargazerCount: stars, languages: languages(size, after) }],
        pageInfo: pageInfo(next),
      },
    },
  })
  const replies = [
    {
      user: {
        followers: { totalCount: 3 },
        contributionsCollection: {
          totalCommitContributions: 12,
          totalPullRequestContributions: 2,
          totalIssueContributions: 1,
          contributionCalendar: {
            weeks: [{ contributionDays: [{ date: '2026-12-10', contributionCount: 4 }] }],
          },
        },
      },
    },
    repos(3, 12, 'next', 'more'),
    { node: { languages: languages(8) } },
    repos(5, 3),
  ]
  t.mock.method(globalThis, 'fetch', async (_, req) => {
    const { variables } = JSON.parse(req.body)
    if (replies.length === 2) assert.equal(variables.after, 'more')
    if (replies.length === 1) assert.equal(variables.cursor, 'next')
    return Response.json({ data: replies.shift() })
  })
  await import(pathToFileURL(join(dir, 'fetch.mjs')))
  const data = JSON.parse(await readFile(join(dir, 'data/github.json')))
  assert.deepEqual(data.languages, { Lua: 23 })
  assert.deepEqual(
    [data.repos, data.stars, data.followers, data.commits, data.prs, data.issues],
    [2, 8, 3, 12, 2, 1],
  )
  assert.deepEqual(data.days, [['2026-12-10', 4]])
})
test('README references 16 pairs of self-contained valid SVGs', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8')
  assert.equal(readme.match(/<img [^>]+alt="[^"]+"/g).length, 16)
  assert.equal(readme.match(/<a href=/g).length, 8)
  const paths = [...readme.matchAll(/srcset="([^"]+)"/g)]
  assert.equal(paths.length, 32)
  for (const [, path] of paths) {
    const svg = await readFile(new URL('../' + path, import.meta.url), 'utf8')
    assert.equal(XMLValidator.validate(svg), true, path)
    assert.match(svg, /data:font\/woff2;base64,/)
    assert.match(svg, /prefers-reduced-motion:no-preference/)
    assert.doesNotMatch(svg, /<script|:hover|href=|url\(https?:/)
  }
})
