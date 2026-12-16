import { readFile, mkdir, writeFile } from 'node:fs/promises'
const token = process.env.GITHUB_TOKEN
if (!token) {
  console.log('No GITHUB_TOKEN. Skipping GitHub refresh and keeping any cached data.')
  process.exit(0)
}
const local = (path) => new URL(path, import.meta.url)
const { username } = JSON.parse(await readFile(local('config.json')))
async function query(query, variables) {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(60000),
  })
  if (!response.ok) throw Error('GitHub HTTP ' + response.status)
  const { data, errors } = await response.json()
  if (errors) throw Error(errors.map((e) => e.message).join('\n'))
  return data
}
const { user } = await query(
  `query($login:String!){
  user(login:$login){
    followers { totalCount }
    contributionsCollection {
      totalCommitContributions totalPullRequestContributions totalIssueContributions
      contributionCalendar { weeks { contributionDays { date contributionCount } } }
    }
  }
}`,
  { login: username },
)
const c = user.contributionsCollection
const data = {
  username,
  followers: user.followers.totalCount,
  commits: c.totalCommitContributions,
  prs: c.totalPullRequestContributions,
  issues: c.totalIssueContributions,
  days: c.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .map((d) => [d.date, d.contributionCount]),
  stars: 0,
  repos: 0,
  languages: {},
}
const languages =
  'languages(first:100,after:$after){ edges{size node{name}} pageInfo{hasNextPage endCursor} }'
let cursor = null
do {
  const { user } = await query(
    `query($login:String!,$cursor:String,$after:String){
    user(login:$login){
      repositories(first:30,after:$cursor,privacy:PUBLIC,ownerAffiliations:[OWNER]){
        nodes{id stargazerCount ${languages}} pageInfo{hasNextPage endCursor}
      }
    }
  }`,
    { login: username, cursor, after: null },
  )
  const { nodes, pageInfo } = user.repositories
  for (const repo of nodes) {
    data.repos++
    data.stars += repo.stargazerCount
    let page = repo.languages
    while (page) {
      for (const { node, size } of page.edges)
        data.languages[node.name] = (data.languages[node.name] ?? 0) + size
      if (!page.pageInfo.hasNextPage) break
      const result = await query(
        `query($id:ID!,$after:String){
        node(id:$id){... on Repository{ ${languages} }}
      }`,
        { id: repo.id, after: page.pageInfo.endCursor },
      )
      page = result.node.languages
    }
  }
  cursor = pageInfo.hasNextPage ? pageInfo.endCursor : null
} while (cursor)
await mkdir(local('data/'), { recursive: true })
await writeFile(local('data/github.json'), JSON.stringify(data, null, 2))
