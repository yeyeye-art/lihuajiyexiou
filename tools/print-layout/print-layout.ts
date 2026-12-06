/** Plan printable tiles. Paper, margins and overlap are physical millimetres.
 * Returned rectangles use the original design's millimetre coordinates.
 */
export const PAPER_SIZES: Record<string, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  A3: { width: 297, height: 420 },
  A5: { width: 148, height: 210 },
  Letter: { width: 215.9, height: 279.4 },
}

export interface PrintConfig {
  paperSize: string
  customWidthMm?: number
  customHeightMm?: number
  marginMm: number
  overlapMm: number
  scale: number
}

export const DEFAULT_PRINT_CONFIG: PrintConfig = {
  paperSize: 'A4', marginMm: 10, overlapMm: 10, scale: 1,
}

export interface PageLayout {
  totalPages: number
  columns: number
  rows: number
  error?: string
  pages: {
    pageX: number
    pageY: number
    offsetXMm: number
    offsetYMm: number
    widthMm: number
    heightMm: number
  }[]
}

function invalid(error: string): PageLayout {
  return { totalPages: 0, columns: 0, rows: 0, pages: [], error }
}

function tileCount(length: number, printable: number, step: number): number {
  const extra = Math.max(0, (length - printable) / step)
  return 1 + Math.ceil(extra - Number.EPSILON * Math.max(1, extra) * 8)
}

export function calculatePageLayout(width: number, height: number, config = DEFAULT_PRINT_CONFIG): PageLayout {
  const { marginMm, overlapMm, scale } = config
  const custom = config.customWidthMm !== undefined || config.customHeightMm !== undefined
  const paper = custom ? { width: config.customWidthMm, height: config.customHeightMm } : PAPER_SIZES[config.paperSize]
  if (![width, height, scale].every(n => Number.isFinite(n) && n > 0))
    return invalid('作品宽度、高度和打印比例须为正数。')
  if (!paper || !Number.isFinite(paper.width) || !Number.isFinite(paper.height))
    return invalid('请选择纸张或填写完整的自定义纸张尺寸。')
  if (![marginMm, overlapMm].every(n => Number.isFinite(n) && n >= 0))
    return invalid('边距和重叠宽度须为非负数。')

  const areaW = paper.width! - 2 * marginMm
  const areaH = paper.height! - 2 * marginMm
  if (overlapMm >= Math.min(areaW, areaH))
    return invalid('扣除边距后的纸张宽度和高度都须大于重叠宽度。')
  const stepX = areaW - overlapMm
  const stepY = areaH - overlapMm
  const columns = tileCount(width * scale, areaW, stepX)
  const rows = tileCount(height * scale, areaH, stepY)
  const totalPages = columns * rows
  if (!Number.isSafeInteger(totalPages) || totalPages > 10000)
    return invalid('分页超过 10,000 页，请检查作品尺寸和打印比例。')

  const pages: PageLayout['pages'] = []
  for (let pageY = 0; pageY < rows; pageY++) {
    for (let pageX = 0; pageX < columns; pageX++) {
      const x = pageX * stepX
      const y = pageY * stepY
      pages.push({ pageX, pageY, offsetXMm: x / scale, offsetYMm: y / scale,
        widthMm: Math.min(areaW / scale, width - x / scale),
        heightMm: Math.min(areaH / scale, height - y / scale) })
    }
  }
  return { totalPages, rows, columns, pages }
}
