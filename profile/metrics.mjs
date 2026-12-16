export function sampleData() {
  let seed = 23
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return {
    sample: true,
    commits: 864,
    prs: 73,
    issues: 26,
    stars: 142,
    repos: 19,
    languages: { TypeScript: 37, JavaScript: 25, Rust: 18, Lua: 12, CSS: 6, HTML: 2 },
    days: Array.from({ length: 365 }, (_, i) => [
      new Date(Date.UTC(2025, 11, 17 + i)).toISOString().slice(0, 10),
      rand() < 0.38 && i < 357 && (i < 180 || i > 205) ? 0 : Math.ceil(rand() ** 2 * 14),
    ]),
  }
}

export function streaks(days) {
  let current = [],
    longest = [],
    total = 0
  for (const [date, count] of days) {
    total += count
    if (count) {
      current.push(date)
      if (current.length > longest.length) longest = current
    } else if (date !== days.at(-1)[0]) current = []
  }
  return { total, longest, current }
}

// Largest remainders keep the displayed shares and the hundred cells in sync.
export function shares(bytes) {
  const entries = Object.entries(bytes)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
  const sum = (list) => list.reduce((n, [, v]) => n + v, 0)
  const total = sum(entries)
  if (entries.length > 6) entries.splice(5, Infinity, ['Other', sum(entries.slice(5))])
  const rows = entries.map(([name, size]) => {
    const exact = (size * 100) / total
    return { name, n: Math.floor(exact), remainder: exact % 1 }
  })
  const left = 100 - rows.reduce((s, r) => s + r.n, 0)
  for (const row of [...rows].sort((a, b) => b.remainder - a.remainder).slice(0, left)) row.n++
  return rows
}
