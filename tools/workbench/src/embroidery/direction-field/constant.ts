/**
 * V3.3: 丝理方向场
 * direction-field/constant.ts
 *
 * 支持：固定角度、放射方向、中心轴方向
 */
import { Point } from '../geometry/containment'
import { DirectionControlPoint } from '../stitch-types'

/**
 * 固定角度方向场：所有位置返回同一角度
 */
export function constantAngleField(angleDeg: number): (p: Point) => number {
  return (_p: Point) => angleDeg
}

/**
 * 放射方向场：从中心点向外辐射
 */
export function radialField(center: Point): (p: Point) => number {
  return (p: Point) => {
    const angle = Math.atan2(p.y - center.y, p.x - center.x) * 180 / Math.PI
    return ((angle % 180) + 180) % 180
  }
}

/**
 * 中心轴方向场：沿长轴方向
 */
export function axisField(axisAngleDeg: number): (p: Point) => number {
  return (_p: Point) => axisAngleDeg
}

/**
 * 轮廓方向场：沿边界切线方向（取最近边界点的切线）
 */
export function contourField(contour: Point[]): (p: Point) => number {
  return (p: Point) => {
    let minDist = Infinity
    let nearestIdx = 0

    for (let i = 0; i < contour.length; i++) {
      const d = (p.x - contour[i].x) ** 2 + (p.y - contour[i].y) ** 2
      if (d < minDist) {
        minDist = d
        nearestIdx = i
      }
    }

    // 取相邻点的切线方向
    const prev = contour[Math.max(0, nearestIdx - 1)]
    const next = contour[Math.min(contour.length - 1, nearestIdx + 1)]
    const angle = Math.atan2(next.y - prev.y, next.x - prev.x) * 180 / Math.PI
    return ((angle % 180) + 180) % 180
  }
}

/**
 * 基于控制点的方向场插值（简单反距离权重）
 */
export function controlPointField(
  controls: DirectionControlPoint[]
): (p: Point) => number {
  return (p: Point) => {
    let totalWeight = 0
    let weightedAngleRadians = 0

    for (const cp of controls) {
      const dist = Math.sqrt((p.x - cp.positionMm.x) ** 2 + (p.y - cp.positionMm.y) ** 2)
      const weight = 1 / (1 + dist / cp.influenceRadiusMm)

      // 角度插值按180°周期（丝理无方向正反）
      const rad = cp.angleDeg * Math.PI / 180
      weightedAngleRadians += weight * rad
      totalWeight += weight
    }

    if (totalWeight === 0) return 0
    return (weightedAngleRadians / totalWeight * 180 / Math.PI + 180) % 180
  }
}
