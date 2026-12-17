import { describe, expect, it } from 'vitest'
import { tabFromHash } from './route'

describe('tabFromHash', () => {
  it('takes the part before the query', () => {
    expect(tabFromHash('#reference?q=dream%20cap')).toBe('reference')
    expect(tabFromHash('#bay')).toBe('bay')
    expect(tabFromHash('')).toBe('')
  })
  it('survives a malformed escape', () => {
    expect(tabFromHash('#%E0%A4%A')).toBe('')
  })
})
