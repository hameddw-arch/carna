import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { reloadOnMissingChunk } from './chunkReload'

let target: EventTarget
const fail = () => target.dispatchEvent(new Event('vite:preloadError'))

beforeEach(() => {
  vi.useFakeTimers()
  target = new EventTarget()
  const store = new Map<string, string>()
  vi.stubGlobal('window', target)
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v) },
  })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

it('reloads once, then not again until the gap has passed', () => {
  const reload = vi.fn()
  reloadOnMissingChunk(reload)
  fail()
  fail()
  expect(reload).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(31_000)
  fail()
  expect(reload).toHaveBeenCalledTimes(2)
})

it('never reloads without storage, which would leave no loop protection', () => {
  vi.stubGlobal('sessionStorage', { getItem: () => { throw new Error('blocked') } })
  const reload = vi.fn()
  reloadOnMissingChunk(reload)
  fail()
  expect(reload).not.toHaveBeenCalled()
})
