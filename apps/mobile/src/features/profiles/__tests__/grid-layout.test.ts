import { isValidGrid, moveSlot, reflow, trimPages } from '../grid-layout'

const page = (size: number, items: Record<number, string> = {}) =>
  Array.from({ length: size }, (_, i) => items[i] ?? null)

const ten = page(15, Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i, `b${i}`])))

describe('grid layout', () => {
  it('reflows 10 buttons from 5×3 into 3×2 pages keeping order', () => {
    const pages = reflow([ten], 6)
    expect(pages).toEqual([
      ['b0', 'b1', 'b2', 'b3', 'b4', 'b5'],
      ['b6', 'b7', 'b8', 'b9', null, null],
    ])
  })

  it('growing the grid pulls later pages back and keeps gaps', () => {
    const pages = reflow([page(6, { 1: 'a' }), page(6, { 0: 'b' })], 15)
    expect(pages).toEqual([page(15, { 1: 'a', 6: 'b' })])
  })

  it('never loses buttons, even when shrinking to 1×1', () => {
    expect(reflow([ten], 1).flat().filter(Boolean)).toEqual(ten.filter(Boolean))
  })

  it('an empty deck keeps one empty page', () => {
    expect(reflow([page(15)], 6)).toEqual([page(6)])
    expect(trimPages([page(6), page(6)])).toEqual([page(6)])
  })

  it('moves to an empty slot on another page', () => {
    const pages = [page(4, { 0: 'a' }), page(4, { 3: 'b' })]
    expect(moveSlot(pages, { page: 0, slot: 0 }, { page: 1, slot: 1 }, 4)).toEqual([
      page(4),
      page(4, { 1: 'a', 3: 'b' }),
    ])
  })

  it('swaps with an occupied target', () => {
    const pages = [page(4, { 0: 'a', 2: 'b' })]
    expect(moveSlot(pages, { page: 0, slot: 0 }, { page: 0, slot: 2 }, 4)).toEqual([
      page(4, { 0: 'b', 2: 'a' }),
    ])
  })

  it('moving past the last page appends a page; emptied trailing pages are trimmed', () => {
    const pages = [page(4, { 0: 'a', 1: 'b' })]
    const moved = moveSlot(pages, { page: 0, slot: 1 }, { page: 1, slot: 0 }, 4)
    expect(moved).toEqual([page(4, { 0: 'a' }), page(4, { 0: 'b' })])
    expect(moveSlot(moved, { page: 1, slot: 0 }, { page: 0, slot: 3 }, 4)).toEqual([
      page(4, { 0: 'a', 3: 'b' }),
    ])
  })

  it('validates grid limits', () => {
    expect(isValidGrid({ rows: 3, cols: 5 })).toBe(true)
    expect(isValidGrid({ rows: 0, cols: 5 })).toBe(false)
    expect(isValidGrid({ rows: 6, cols: 5 })).toBe(false)
    expect(isValidGrid({ rows: 2.5, cols: 5 })).toBe(false)
  })
})
