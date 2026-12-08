/**
 * V3.5: 工艺诊断
 * diagnostics/boundary-check.ts
 *
 * 检测：越界、零长度、过长、孔洞穿越、重叠
 */
import { StitchSegment, DiagnosticResult } from '../stitch-types'
import { clipSegmentToRegion } from '../geometry/clipping'
import { Point } from '../geometry/containment'

/**
 * 对一组针迹执行工艺诊断
 */
export function diagnoseStitches(
  stitches: StitchSegment[],
  regionId: string,
  outerPolygon: Point[],
  holePolygons: Point[][]
): DiagnosticResult {
  const issues: DiagnosticResult['issues'] = []

  let totalLength = 0
  let validCount = 0

  for (const stitch of stitches) {
    const start: Point = stitch.startMm
    const end: Point = stitch.endMm
    const length = Math.hypot(end.x-start.x,end.y-start.y)
    // 1. 零长度检测
    if (length <= 1e-9) {
      issues.push({
        type: 'zeroLength',
        severity: 'error',
        message: `针迹 ${stitch.id} 长度过短 (${stitch.lengthMm}mm)`,
        stitchId: stitch.id
      })
      continue
    }

    // 2. 过长检测
    if (length > 15) {
      issues.push({
        type: 'tooLong',
        severity: 'warning',
        message: `针迹 ${stitch.id} 长度过长 (${stitch.lengthMm}mm)，建议分区`,
        stitchId: stitch.id
      })
    }

    const covered = (outer: Point[], holes: Point[][]) => clipSegmentToRegion(start,end,outer,holes).reduce((sum,s)=>sum+Math.hypot(s.end.x-s.start.x,s.end.y-s.start.y),0)
    if (!Number.isFinite(length) || covered(outerPolygon,holePolygons) < length-1e-7) {
      const inHole = holePolygons.some(hole=>covered(hole,[])>1e-7)
      issues.push({
        type: inHole ? 'holeCrossing' : 'overflow',
        severity: 'error',
        message: inHole
          ? `针迹 ${stitch.id} 穿越内部孔洞`
          : `针迹 ${stitch.id} 越出区域边界`,
        stitchId: stitch.id
      })
      continue
    }

    // 4. 非法坐标检测
    if (!isFinite(start.x) || !isFinite(start.y) || !isFinite(end.x) || !isFinite(end.y)) {
      issues.push({
        type: 'overflow',
        severity: 'error',
        message: `针迹 ${stitch.id} 存在非法坐标 (NaN/Infinity)`,
        stitchId: stitch.id
      })
      continue
    }

    totalLength += length
    validCount++
  }

  // 计算覆盖率（简化：有效针迹长度 / 区域面积）
  const area = polygonArea(outerPolygon) - holePolygons.reduce((sum,h)=>sum+polygonArea(h),0)
  const coverage = area > 0 ? Math.min(100, (totalLength * 0.3 / area) * 100) : 0

  return {
    regionId,
    issues,
    stats: {
      totalStitches: validCount,
      totalLengthMm: Math.round(totalLength * 10) / 10,
      coveragePercent: Math.round(coverage * 10) / 10
    }
  }
}

function polygonArea(points: Point[]): number {
  if (points.length < 3) return 0
  let area = 0
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length
    area += points[i].x * points[j].y
    area -= points[j].x * points[i].y
  }
  return Math.abs(area / 2)
}
