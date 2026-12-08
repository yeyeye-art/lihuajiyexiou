/**
 * V3.1: 曲线弧长采样与切线计算
 * curve-sampling.ts
 */
import { Point } from './containment'

/**
 * 计算折线总弧长
 */
export function polylineLength(points: Point[]): number {
  let total = 0
  for (let i = 0; i < points.length - 1; i++) {
    total += distance(points[i], points[i + 1])
  }
  return total
}

/**
 * 两点距离
 */
export function distance(a: Point, b: Point): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)
}

/**
 * 沿折线按弧长采样
 * @param points 折线顶点
 * @param spacingMm 采样间距
 * @returns 采样点数组（包含起点）
 */
export function samplePolylineBySpacing(
  points: Point[],
  spacingMm: number
): Point[] {
  if (points.length < 2 || spacingMm <= 0) return points

  const samples: Point[] = [points[0]]
  let accumulatedDist = 0
  let nextSampleDist = spacingMm

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    const segLen = distance(a, b)

    while (accumulatedDist + segLen >= nextSampleDist) {
      const t = (nextSampleDist - accumulatedDist) / segLen
      samples.push({
        x: a.x + t * (b.x - a.x),
        y: a.y + t * (b.y - a.y)
      })
      nextSampleDist += spacingMm
    }

    accumulatedDist += segLen
  }

  return samples
}

/**
 * 计算某点处的切线方向（角度，度）
 * @param alongPoint 沿曲线的位置（弧长）
 * @param points 折线顶点
 */
export function tangentAngleAt(
  alongDist: number,
  points: Point[]
): number {
  let accumulated = 0

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    const segLen = distance(a, b)

    if (accumulated + segLen >= alongDist) {
      const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI
      return (angle + 360) % 180  // 丝理方向按180°周期
    }
    accumulated += segLen
  }

  // 末端返回最后一段的角度
  const last = points.length - 1
  if (last >= 1) {
    const a = points[last - 1]
    const b = points[last]
    return (Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI + 360) % 180
  }

  return 0
}

/**
 * 简化多边形边界（RDP 算法，复用已有实现）
 */
export function simplifyPolygon(
  points: Point[],
  tolerance: number
): Point[] {
  if (points.length <= 3) return points

  let maxDist = 0
  let maxIdx = 0
  const start = points[0]
  const end = points[points.length - 1]

  for (let i = 1; i < points.length - 1; i++) {
    const dist = perpendicularDist(points[i], start, end)
    if (dist > maxDist) {
      maxDist = dist
      maxIdx = i
    }
  }

  if (maxDist > tolerance) {
    const left = simplifyPolygon(points.slice(0, maxIdx + 1), tolerance)
    const right = simplifyPolygon(points.slice(maxIdx), tolerance)
    return [...left.slice(0, -1), ...right]
  } else {
    return [start, end]
  }
}

function perpendicularDist(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.sqrt(dx * dx + dy * dy)
  if (len === 0) return distance(p, a)
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len
}
