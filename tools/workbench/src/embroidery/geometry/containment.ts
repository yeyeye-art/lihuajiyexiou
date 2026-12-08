/**
 * V3.1: 点在多边形内判断（射线法 Ray Casting）
 * containment.ts
 */

export interface Point {
  x: number
  y: number
}

/**
 * 判断点是否在多边形内部
 * @param point 待判断点
 * @param polygon 多边形顶点数组
 * @returns true=内部/边界, false=外部
 */
export function pointInPolygon(point: Point, polygon: Point[]): boolean {
  if (polygon.length < 3) return false

  let inside = false
  const x = point.x
  const y = point.y

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x
    const yi = polygon[i].y
    const xj = polygon[j].x
    const yj = polygon[j].y

    // 检查点是否在边界上
    if (onSegment(point, { x: xi, y: yi }, { x: xj, y: yj })) {
      return true
    }

    const intersect =
      ((yi > y) !== (yj > y)) &&
      (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
    if (intersect) inside = !inside
  }

  return inside
}

/**
 * 检查点是否在线段上
 */
function onSegment(p: Point, a: Point, b: Point): boolean {
  const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
  if (Math.abs(cross) > 0.001) return false

  const dot = (p.x - a.x) * (p.x - b.x) + (p.y - a.y) * (p.y - b.y)
  return dot <= 0
}

/**
 * 判断点是否在带孔洞的区域内
 * 外轮廓内部 + 所有孔洞外部
 */
export function pointInRegion(
  point: Point,
  outerPolygon: Point[],
  holePolygons: Point[][]
): boolean {
  if (!pointInPolygon(point, outerPolygon)) return false

  for (const hole of holePolygons) {
    if (pointInPolygon(point, hole)) return false
  }

  return true
}
