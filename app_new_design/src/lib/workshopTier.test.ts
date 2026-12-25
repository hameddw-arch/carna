import { describe, expect, it } from 'vitest'
import { homeWorkshops, paidFirst, type PaidTier } from './workshopTier'

const w = (id: string, paid_tier: PaidTier = null, verified = false) => ({ id, paid_tier, verified })
const ids = (list: { id: string }[]) => list.map(x => x.id)

describe('paidFirst', () => {
  it('puts gold, then featured, then the rest, keeping the order inside each group', () => {
    expect(ids(paidFirst([w('a'), w('f1', 'featured'), w('b'), w('g', 'gold'), w('f2', 'featured')])))
      .toEqual(['g', 'f1', 'f2', 'a', 'b'])
  })
})

describe('homeWorkshops', () => {
  it('shows gold first, then verified; featured gets no place of its own', () => {
    expect(ids(homeWorkshops([w('a'), w('f', 'featured'), w('v', null, true), w('g', 'gold')], 3))).toEqual(['g', 'v', 'a'])
  })
  it('rotates gold workshops when there are more than places', () => {
    const gold = ['1', '2', '3'].map(id => w(id, 'gold'))
    expect(ids(homeWorkshops(gold, 2, () => 0))).toEqual(['2', '3'])
    expect(ids(homeWorkshops(gold, 2, () => 0.99))).toEqual(['1', '2'])
  })
})
