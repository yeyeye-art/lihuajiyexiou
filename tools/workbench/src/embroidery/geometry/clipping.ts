/**
 * V3.1: 线段与区域裁切
 * clipping.ts
 *
 * 将候选针段裁切到有效区域内（外轮廓内、孔洞外）
 * 使用 Liang-Barsky 线段裁剪算法 + 多边形交点检测
 */
import { Point, pointInRegion } from './containment'

/**
 * 线段与多边形求交（返回所有交点）
 */
function segmentPolygonIntersections(
  p1: Point, p2: Point,
  polygon: Point[]
): Point[] {
  const intersections: Point[] = []

  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    const hit = segmentIntersect(p1, p2, a, b)
    if (hit) intersections.push(hit)
  }

  return intersections
}

/**
 * 两线段求交
 */
function segmentIntersect(p1: Point, p2: Point, p3: Point, p4: Point): Point | null {
  const d1x = p2.x - p1.x
  const d1y = p2.y - p1.y
  const d2x = p4.x - p3.x
  const d2y = p4.y - p3.y

  const denom = d1x * d2y - d1y * d2x
  if (Math.abs(denom) < 1e-10) return null

  const t = ((p3.x - p1.x) * d2y - (p3.y - p1.y) * d2x) / denom
  const u = ((p3.x - p1.x) * d1y - (p3.y - p1.y) * d1x) / denom

  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return {
      x: p1.x + t * d1x,
      y: p1.y + t * d1y
    }
  }
  return null
}

/**
 * 将线段裁切到有效区域内
 * @returns 裁切后的有效线段数组（可能多段）
 */
export function clipSegmentToRegion(
  segStart: Point,
  segEnd: Point,
  outerPolygon: Point[],
  holePolygons: Point[][]
): { start: Point; end: Point }[] {
  const result: { start: Point; end: Point }[] = []

  // 收集所有交点（外轮廓 + 孔洞）
  const allIntersections: Point[] = []
  allIntersections.push(...segmentPolygonIntersections(segStart, segEnd, outerPolygon))
  for (const hole of holePolygons) {
    allIntersections.push(...segmentPolygonIntersections(segStart, segEnd, hole))
  }

  // 加上起点和终点
  const allPoints: Point[] = [segStart, ...allIntersections, segEnd]

  // 沿线段排序（按到起点的距离）
  const dx = segEnd.x - segStart.x
  const dy = segEnd.y - segStart.y
  const len = Math.sqrt(dx * dx + dy * dy)
  if (len < 1e-10) return []

  allPoints.sort((a, b) => {
    const ta = ((a.x - segStart.x) * dx + (a.y - segStart.y) * dy) / (len * len)
    const tb = ((b.x - segStart.x) * dx + (b.y - segStart.y) * dy) / (len * len)
    return ta - tb
  })

  // 遍历相邻点对，判断中点是否在有效区域内
  for (let i = 0; i < allPoints.length - 1; i++) {
    const a = allPoints[i]
    const b = allPoints[i + 1]
    const mid: Point = {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2
    }

    if (pointInRegion(mid, outerPolygon, holePolygons)) {
      // 过滤过短的段
      const segLen = Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2)
      if (segLen > 1e-9) {
        result.push({ start: a, end: b })
      }
    }
  }

  return result
}

/**
 * 批量裁切一组候选针段
 */
export function clipSegmentsBatch(
  segments: { start: Point; end: Point }[],
  outerPolygon: Point[],
  holePolygons: Point[][]
): { start: Point; end: Point }[] {
  const result: { start: Point; end: Point }[] = []

  for (const seg of segments) {
    const clipped = clipSegmentToRegion(seg.start, seg.end, outerPolygon, holePolygons)
    result.push(...clipped)
  }

  return result
}
