/**
 * V3.2: 齐针引擎（平针绣）
 * straight.ts
 *
 * 核心算法：平行扫描线与区域求交，形成边到边的针段
 * 特点：方向一致、针脚平行、边缘整齐
 */
import { Point } from '../geometry/containment'
import { clipSegmentToRegion } from '../geometry/clipping'
import { StitchSegment } from '../stitch-types'

export interface StraightParams {
  angleDeg: number      // 针迹方向（度）
  spacingMm: number      // 针距
  stitchLengthMm: number // 单针最大长度
}

/**
 * 生成齐针针迹
 * @param outerPolygon 外轮廓（毫米坐标）
 * @param holePolygons 孔洞
 * @param params 工艺参数
 * @param seed 随机种子
 */
export function generateStraightStitches(
  outerPolygon: Point[],
  holePolygons: Point[][],
  params: StraightParams,
  seed: number = 0
): StitchSegment[] {
  const stitches: StitchSegment[] = []

  // 1. 计算区域包围盒
  const bbox = getBoundingBox(outerPolygon)

  // 2. 生成平行扫描线
  const angleRad = params.angleDeg * Math.PI / 180
  const dirX = Math.cos(angleRad)
  const dirY = Math.sin(angleRad)
  const normalX = -dirY
  const normalY = dirX

  // 沿法线方向生成扫描线
  const diag = Math.sqrt(
    (bbox.maxX - bbox.minX) ** 2 + (bbox.maxY - bbox.minY) ** 2
  )

  let stitchOrder = 0

  for (let offset = -diag; offset <= diag; offset += params.spacingMm) {
    // 扫描线起点（沿法线偏移）
    const centerX = (bbox.minX + bbox.maxX) / 2 + normalX * offset
    const centerY = (bbox.minY + bbox.maxY) / 2 + normalY * offset

    // 沿方向线延伸足够长
    const len = diag * 2
    const start: Point = {
      x: centerX - dirX * len,
      y: centerY - dirY * len
    }
    const end: Point = {
      x: centerX + dirX * len,
      y: centerY + dirY * len
    }

    // 3. 裁切到有效区域
    const clipped = clipSegmentToRegion(start, end, outerPolygon, holePolygons)

    // 4. 按针长切分
    for (const seg of clipped) {
      const segments = splitByMaxLength(seg.start, seg.end, params.stitchLengthMm)
      for (const s of segments) {
        const length = Math.sqrt((s.end.x - s.start.x) ** 2 + (s.end.y - s.start.y) ** 2)
        if (length < 0.5) continue

        stitches.push({
          id: `straight-${stitchOrder}`,
          regionId: 'current',
          batchId: 'batch-0',
          order: stitchOrder++,
          startMm: s.start,
          endMm: s.end,
          stitchType: 'straight',
          threadId: 'default',
          kind: 'surface',
          lengthMm: Math.round(length * 10) / 10,
          directionDeg: params.angleDeg
        })
      }
    }
  }

  return stitches
}

/**
 * 按最大针长切分线段
 */
function splitByMaxLength(
  start: Point,
  end: Point,
  maxLength: number
): { start: Point; end: Point }[] {
  const totalLen = Math.sqrt((end.x - start.x) ** 2 + (end.y - start.y) ** 2)
  if (totalLen <= maxLength) return [{ start, end }]

  const parts: { start: Point; end: Point }[] = []
  const n = Math.ceil(totalLen / maxLength)

  for (let i = 0; i < n; i++) {
    const t1 = i / n
    const t2 = (i + 1) / n
    parts.push({
      start: {
        x: start.x + (end.x - start.x) * t1,
        y: start.y + (end.y - start.y) * t1
      },
      end: {
        x: start.x + (end.x - start.x) * t2,
        y: start.y + (end.y - start.y) * t2
      }
    })
  }

  return parts
}

/**
 * 计算多边形包围盒
 */
function getBoundingBox(polygon: Point[]) {
  let minX = Infinity, minY = Infinity
  let maxX = -Infinity, maxY = -Infinity

  for (const p of polygon) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }

  return { minX, minY, maxX, maxY }
}
