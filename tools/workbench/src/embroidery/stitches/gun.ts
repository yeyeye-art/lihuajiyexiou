/**
 * V3.2: 滚针引擎
 * gun.ts
 *
 * 核心算法：沿中心曲线按弧长采样，转角处缩短针段
 * 特点：沿曲线组织连续针脚，适合线状结构
 */
import { Point } from '../geometry/containment'
import { samplePolylineBySpacing, tangentAngleAt, distance } from '../geometry/curve-sampling'
import { StitchSegment } from '../stitch-types'

export interface GunParams {
  centerline: Point[]    // 中心引导曲线
  spacingMm: number       // 针距
  stitchLengthMm: number  // 单针长度
  curvatureShorten: number // 转角缩短系数（0~1，越大缩短越多）
}

export function generateGunStitches(
  centerline: Point[],
  params: GunParams
): StitchSegment[] {
  const stitches: StitchSegment[] = []

  if (centerline.length < 2) return stitches

  // 1. 沿中心曲线按弧长采样
  const samples = samplePolylineBySpacing(centerline, params.spacingMm)

  let stitchOrder = 0
  let accumulatedDist = 0

  for (let i = 0; i < samples.length - 1; i++) {
    const start = samples[i]
    const end = samples[i + 1]

    // 2. 计算局部曲率，转角处缩短针段
    const angle1 = tangentAngleAt(accumulatedDist, centerline)
    const angle2 = tangentAngleAt(accumulatedDist + params.spacingMm, centerline)
    const angleDiff = Math.abs(angle2 - angle1)

    // 转角越大，针段越短
    const shortenFactor = 1 - Math.min(angleDiff / 90, 1) * params.curvatureShorten
    const effectiveLen = params.stitchLengthMm * shortenFactor

    // 3. 按有效针长切分
    const segLen = distance(start, end)
    if (segLen < 0.3) continue

    const effectiveEnd: Point = {
      x: start.x + (end.x - start.x) * Math.min(effectiveLen / segLen, 1),
      y: start.y + (end.y - start.y) * Math.min(effectiveLen / segLen, 1)
    }

    stitches.push({
      id: `gun-${stitchOrder}`,
      regionId: 'current',
      batchId: 'batch-0',
      order: stitchOrder++,
      startMm: start,
      endMm: effectiveEnd,
      stitchType: 'gun',
      threadId: 'default',
      kind: 'surface',
      lengthMm: Math.round(segLen * 10) / 10,
      directionDeg: Math.round(angle1 * 10) / 10
    })

    accumulatedDist += segLen
  }

  return stitches
}
