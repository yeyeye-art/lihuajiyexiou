/**
 * V3.6: 针迹数据导出
 * export/stitch-export.ts
 *
 * 支持 JSON、CSV、SVG 三种格式
 */
import { StitchSegment, KnotStitch } from '../stitch-types'

/**
 * 导出为 JSON（完整工程数据）
 */
export function exportStitchesJSON(
  stitches: StitchSegment[],
  knots: KnotStitch[],
  regionName: string
): string {
  return JSON.stringify({
    format: 'lihuaji-stitch',
    version: '3.0.0',
    exportedAt: new Date().toISOString(),
    regionName,
    stitchCount: stitches.length,
    knotCount: knots.length,
    totalLengthMm: Math.round(stitches.reduce((s, st) => s + st.lengthMm, 0) * 10) / 10,
    stitches,
    knots
  }, null, 2)
}

/**
 * 导出为 CSV（每针一行）
 */
export function exportStitchesCSV(stitches: StitchSegment[]): string {
  const header = 'id,batch,order,startX,startY,endX,endY,lengthMm,directionDeg,threadId,type'
  const rows = stitches.map(s =>
    [s.id, s.batchId, s.order,
     s.startMm.x, s.startMm.y,
     s.endMm.x, s.endMm.y,
     s.lengthMm, s.directionDeg,
     s.threadId, s.stitchType
    ].join(',')
  )
  return [header, ...rows].join('\n')
}

/**
 * 导出为 SVG（针迹可视化）
 */
export function exportStitchesSVG(
  stitches: StitchSegment[],
  width: number,
  height: number
): string {
  const lines = stitches.map(s =>
    `<line x1="${s.startMm.x}" y1="${s.startMm.y}" x2="${s.endMm.x}" y2="${s.endMm.y}"
      stroke="${s.stitchType === 'knot' ? '#e74c3c' : '#333'}"
      stroke-width="${s.kind === 'knot' ? 0.5 : 0.3}"
      stroke-linecap="round"/>`
  ).join('\n  ')

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="#faf8f3"/>
  ${lines}
</svg>`
}

/**
 * 触发文件下载
 */
export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
