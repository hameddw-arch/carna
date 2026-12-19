import { describe, expect, it } from 'vitest'

// Follow-up 5: <Icon> renders nothing for a name missing from its map, so a
// typo or a Material name never added after the lucide switch fails silently.
// This reads the sources as text and checks every literal icon name.
const sources = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.ts'],
  { query: '?raw', import: 'default', eager: true })
const iconSrc = sources['/src/components/Icon.tsx']
const map = iconSrc.slice(iconSrc.indexOf('const ICONS'), iconSrc.indexOf('};', iconSrc.indexOf('const ICONS')))
const defined = new Set([...map.matchAll(/'?([a-z_0-9]+)'?\s*:\s*[A-Z]/g)].map(m => m[1]))

function usedNames(): Map<string, string> {
  const used = new Map<string, string>()
  for (const [rel, t] of Object.entries(sources)) {
    // <Icon name="x"> and every quoted name inside <Icon name={a ? 'x' : 'y'}>
    for (const m of t.matchAll(/<Icon\b[^>]*?\bname=("[^"]*"|\{[^}]*\})/g)) {
      const expr = m[1]
      if (expr.startsWith('"')) used.set(expr.slice(1, -1), rel)
      // Strings on the left of === are compared values, not icon names.
      else for (const n of expr.replace(/===\s*'[^']*'/g, '').matchAll(/'([a-z_0-9]+)'/g)) used.set(n[1], rel)
    }
    // Icon names kept in data: { icon: 'x' } and addLog(..., 'x')
    for (const m of t.matchAll(/\bicon:\s*'([a-z_0-9]+)'/g)) used.set(m[1], rel)
    for (const m of t.matchAll(/\b(?:addLog|onAddLog)\(([^;]*?)\);/gs)) {
      const names = [...m[1].matchAll(/'([a-z_0-9]+)'/g)]
      if (names.length) used.set(names[names.length - 1][1], rel)
    }
  }
  return used
}

describe('Icon map', () => {
  it('parses the map', () => {
    expect(defined.size).toBeGreaterThan(50)
  })

  it('has every icon name the pages use', () => {
    const missing = [...usedNames()].filter(([n]) => !defined.has(n)).map(([n, f]) => `${n} (${f})`)
    expect(missing).toEqual([])
  })
})
