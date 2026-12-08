/**
 * V3.1: 坐标转换
 * pixels -> mm，mm -> pixels
 */

export interface CoordinateSystem {
  pixelsPerMm: number
  originX: number    // 画布原点X（像素）
  originY: number    // 画布原点Y（像素）
}

export const DEFAULT_COORD_SYSTEM: CoordinateSystem = {
  pixelsPerMm: 10,    // 1mm = 10px（约96DPI）
  originX: 0,
  originY: 0
}

/** 像素转毫米 */
export function pixelToMm(
  px: number, py: number,
  system: CoordinateSystem = DEFAULT_COORD_SYSTEM
): { x: number; y: number } {
  return {
    x: Math.round((px - system.originX) / system.pixelsPerMm * 10) / 10,
    y: Math.round((py - system.originY) / system.pixelsPerMm * 10) / 10
  }
}

/** 毫米转像素 */
export function mmToPixel(
  mmX: number, mmY: number,
  system: CoordinateSystem = DEFAULT_COORD_SYSTEM
): { x: number; y: number } {
  return {
    x: Math.round(mmX * system.pixelsPerMm + system.originX),
    y: Math.round(mmY * system.pixelsPerMm + system.originY)
  }
}

/** 路径点数组批量转换 */
export function convertPathPoints(
  points: { x: number; y: number }[],
  from: 'pixel' | 'mm',
  system: CoordinateSystem = DEFAULT_COORD_SYSTEM
): { x: number; y: number }[] {
  if (from === 'pixel') {
    return points.map(p => pixelToMm(p.x, p.y, system))
  } else {
    return points.map(p => mmToPixel(p.x, p.y, system))
  }
}

/** SVG path 字符串转毫米坐标（仅支持 M/L/Z） */
export function svgPathToMm(
  svgPath: string,
  system: CoordinateSystem = DEFAULT_COORD_SYSTEM
): { points: { x: number; y: number }[]; closed: boolean } {
  const points: { x: number; y: number }[] = []
  const regex = /[ML]\s*(-?[\d.]+)[,\s](-?[\d.]+)/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(svgPath)) !== null) {
    const px = parseFloat(match[1])
    const py = parseFloat(match[2])
    points.push(pixelToMm(px, py, system))
  }
  const closed = svgPath.trim().toUpperCase().endsWith('Z')
  return { points, closed }
}
