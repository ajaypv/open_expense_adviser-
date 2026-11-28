/** A tile as fractions of the whole area: where its top-left corner is, and how wide and tall it is (each 0 to 1). */
export interface TileRect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Lays values out as tiles that fill a rectangle with no gaps, each tile's area in proportion to its value
 * ("squarified": tiles are kept as near to square as they can be, so they stay easy to read and to tap).
 * `aspect` is the width over the height of the area. Values come back as rects in the order they were given; a value
 * of zero or less gets no area. The biggest value is placed first, so give them biggest first for the usual layout.
 */
export function layoutTreemap(values: number[], aspect: number): TileRect[] {
  const total = values.reduce((a, v) => a + Math.max(v, 0), 0)
  const rects: TileRect[] = values.map(() => ({ x: 0, y: 0, w: 0, h: 0 }))
  if (total <= 0 || aspect <= 0) return rects

  // Work in a space where the whole area is `aspect` wide and 1 tall, with each value turned into its share of that area.
  const order = values.map((v, i) => ({ i, area: (Math.max(v, 0) / total) * aspect })).filter((r) => r.area > 0).sort((a, b) => b.area - a.area)
  let free = { x: 0, y: 0, w: aspect, h: 1 }

  // The worst (longest-sided) tile if this row were laid along the shorter side of what is free.
  const worst = (row: number[], side: number) => {
    const sum = row.reduce((a, b) => a + b, 0)
    const max = Math.max(...row)
    const min = Math.min(...row)
    return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min))
  }

  let start = 0
  while (start < order.length) {
    const side = Math.min(free.w, free.h)
    const row = [order[start].area]
    let end = start + 1
    while (end < order.length && worst([...row, order[end].area], side) <= worst(row, side)) row.push(order[end++].area)

    // The row fills the short side of what is free, as deep as its tiles' area needs.
    const sum = row.reduce((a, b) => a + b, 0)
    const depth = sum / side
    let at = 0
    for (let k = 0; k < row.length; k++) {
      const length = row[k] / depth
      const rect = rects[order[start + k].i]
      if (free.w >= free.h) Object.assign(rect, { x: free.x, y: free.y + at, w: depth, h: length })
      else Object.assign(rect, { x: free.x + at, y: free.y, w: length, h: depth })
      at += length
    }
    free = free.w >= free.h ? { x: free.x + depth, y: free.y, w: free.w - depth, h: free.h } : { x: free.x, y: free.y + depth, w: free.w, h: free.h - depth }
    start = end
  }

  // Back to fractions of the whole.
  return rects.map((r) => ({ x: r.x / aspect, y: r.y, w: r.w / aspect, h: r.h }))
}
