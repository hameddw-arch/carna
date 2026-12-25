import { describe, expect, it } from 'vitest'
import { safePath } from './safePath'

describe('safePath', () => {
  it('keeps internal paths with their query and hash', () => {
    expect(safePath('/')).toBe('/')
    expect(safePath('/car/1?x=1#a')).toBe('/car/1?x=1#a')
  })
  it.each(['//evil.com', '/\\evil.com', '\\\\evil.com', '/\t/evil.com', '/\n/evil.com', '/x/..//evil.com', '/%2e%2e//evil.com', 'https://evil.com', 'javascript:alert(1)', '', null, undefined, 5, {}])(
    'refuses %j', raw => { expect(safePath(raw)).toBe('/') })
})
