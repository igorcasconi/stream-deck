import { edgeZone, slotFromPoint, slotSize } from '../drop-target'

// 400×200 area, 1 row × 2 cols: slots are 178×168 at x 16–194 and 206–384
const AREA = { width: 400, height: 200 }
const GRID = { rows: 1, cols: 2 }

describe('slotSize', () => {
  it('splits the area minus padding and gaps', () => {
    expect(slotSize(AREA, GRID)).toEqual({ width: 178, height: 168 })
  })
})

describe('slotFromPoint', () => {
  it.each([
    [{ x: 100, y: 100 }, 0],
    [{ x: 300, y: 100 }, 1],
    // gap splits between neighbours, padding snaps to the edge slot
    [{ x: 199, y: 100 }, 0],
    [{ x: 201, y: 100 }, 1],
    [{ x: 2, y: 2 }, 0],
    [{ x: 398, y: 198 }, 1],
  ])('%o → slot %i', (point, slot) => {
    expect(slotFromPoint(point, AREA, GRID)).toBe(slot)
  })

  it('maps rows row-major', () => {
    const grid = { rows: 3, cols: 5 }
    const area = { width: 652, height: 400 }
    const { width, height } = slotSize(area, grid)
    const center = (row: number, col: number) => ({
      x: 16 + col * (width + 12) + width / 2,
      y: 16 + row * (height + 12) + height / 2,
    })
    expect(slotFromPoint(center(0, 0), area, grid)).toBe(0)
    expect(slotFromPoint(center(1, 2), area, grid)).toBe(7)
    expect(slotFromPoint(center(2, 4), area, grid)).toBe(14)
  })

  it.each([
    { x: -1, y: 100 },
    { x: 401, y: 100 },
    { x: 100, y: -1 },
    { x: 100, y: 201 },
  ])('outside the area %o → null', (point) => {
    expect(slotFromPoint(point, AREA, GRID)).toBeNull()
  })
})

describe('edgeZone', () => {
  it.each([
    [0, -1],
    [39, -1],
    [40, 0],
    [200, 0],
    [360, 0],
    [361, 1],
  ])('x=%i → %i', (x, zone) => {
    expect(edgeZone(x, 400)).toBe(zone)
  })

  it('reports no edge before the pager has been measured', () => {
    expect(edgeZone(10, 0)).toBe(0)
    expect(edgeZone(500, 0)).toBe(0)
  })
})
