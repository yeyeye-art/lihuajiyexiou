/**
 * V3.2: 套针引擎
 * tao.ts
 *
 * 核心算法：多批次针段，内缘错落，相邻批次搭接
 * 特点：分批衔接、长短错落、颜色渐变
 */
import { Point } from '../geometry/containment'
import { clipSegmentToRegion } from '../geometry/clipping'
import { StitchSegment } from '../stitch-types'

export interface TaoParams {
  angleDeg: number
  spacingMm: number
  stitchLengthMm: number
  batches: number          // 批次数
  overlapMm: number        // 批次间搭接长度
  lengthVariation: number  // 长短错落幅度（0~1）
}

export function generateTaoStitches(
  outerPolygon: Point[],
  holePolygons: Point[][],
  params: TaoParams,
  seed: number = 0
): StitchSegment[] {
  const stitches: StitchSegment[] = []

  const angleRad = params.angleDeg * Math.PI / 180
  const dirX = Math.cos(angleRad)
  const dirY = Math.sin(angleRad)
  const normalX = -dirY
  const normalY = dirX

  const bbox = getBoundingBox(outerPolygon)
  const diag = Math.sqrt((bbox.maxX - bbox.minX) ** 2 + (bbox.maxY - bbox.minY) ** 2)
  const batchSpacing = params.spacingMm * (1 + (params.batches - 1) * 0.15)

  let stitchOrder = 0

  // 多批次生成
  for (let batch = 0; batch < params.batches; batch++) {
    // 每批有偏移，形成错落
    const offsetShift = batch * batchSpacing
    // 用伪随机实现长短错落（确定性）
    const rand = seededRandom(seed + batch * 100)

    for (let offset = -diag + offsetShift; offset <= diag; offset += batchSpacing) {
      const centerX = (bbox.minX + bbox.maxX) / 2 + normalX * offset
      const centerY = (bbox.minY + bbox.maxY) / 2 + normalY * offset

      const len = diag * 2
      const start: Point = { x: centerX - dirX * len, y: centerY - dirY * len }
      const end: Point = { x: centerX + dirX * len, y: centerY + dirY * len }

      const clipped = clipSegmentToRegion(start, end, outerPolygon, holePolygons)

      for (const seg of clipped) {
        // 套针：每批针长不同，形成错落
        const variation = (rand() - 0.5) * params.lengthVariation
        const batchLen = params.stitchLengthMm * (1 + variation)

        const segments = splitByMaxLength(seg.start, seg.end, batchLen)
        for (const s of segments) {
          const length = Math.sqrt((s.end.x - s.start.x) ** 2 + (s.end.y - s.start.y) ** 2)
          if (length < 0.5) continue

          stitches.push({
            id: `tao-b${batch}-${stitchOrder}`,
            regionId: 'current',
            batchId: `batch-${batch}`,
            order: stitchOrder++,
            startMm: s.start,
            endMm: s.end,
            stitchType: 'tao',
            threadId: `thread-batch-${batch}`,
            kind: 'surface',
            lengthMm: Math.round(length * 10) / 10,
            directionDeg: params.angleDeg
          })
        }
      }
    }
  }

  return stitches
}

function seededRandom(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
}

function splitByMaxLength(start: Point, end: Point, maxLen: number) {
  const total = Math.sqrt((end.x - start.x) ** 2 + (end.y - start.y) ** 2)
  if (total <= maxLen) return [{ start, end }]
  const parts = []
  const n = Math.ceil(total / maxLen)
  for (let i = 0; i < n; i++) {
    parts.push({
      start: { x: start.x + (end.x - start.x) * i / n, y: start.y + (end.y - start.y) * i / n },
      end: { x: start.x + (end.x - start.x) * (i + 1) / n, y: start.y + (end.y - start.y) * (i + 1) / n }
    })
  }
  return parts
}

function getBoundingBox(polygon: Point[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const p of polygon) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  return { minX, minY, maxX, maxY }
}
