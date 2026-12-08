/**
 * V4.1-A02: 二维真实感针迹渲染器（L1轻量模式）
 * 使用Canvas 2D API绘制具有视觉宽度、渐变和微阴影的丝线线段
 * 
 * 用于普通编辑视图和移动端降级
 */

import type { RenderSceneData, RenderStitch, RenderKnot } from '../adapter/stitch-render-adapter'

export interface CanvasRenderOptions {
  canvasWidth: number     // 画布像素宽度
  canvasHeight: number    // 画布像素高度
  mmPerPixel: number      // 毫米/像素比例（用于坐标转换）
  showShadow: boolean     // 是否显示微阴影
  shadowOffsetPx: number   // 阴影偏移
  shadowBlurPx: number    // 阴影模糊
  lineCap: CanvasLineCap  // 线条端点样式
}

export const DEFAULT_CANVAS_OPTIONS: CanvasRenderOptions = {
  canvasWidth: 800,
  canvasHeight: 600,
  mmPerPixel: 0.2, // 1像素 = 0.2mm
  showShadow: true,
  shadowOffsetPx: 1,
  shadowBlurPx: 2,
  lineCap: 'round',
}

/**
 * 在Canvas上绘制整个绣面
 */
export function renderSceneToCanvas(
  ctx: CanvasRenderingContext2D,
  scene: RenderSceneData,
  options: Partial<CanvasRenderOptions> = {}
): void {
  const opts = { ...DEFAULT_CANVAS_OPTIONS, ...options }

  // 清空画布
  ctx.clearRect(0, 0, opts.canvasWidth, opts.canvasHeight)

  // 计算绣面边界居中
  const bounds = scene.bounds
  const sceneWidthMm = bounds.maxX - bounds.minX
  const sceneHeightMm = bounds.maxY - bounds.minY

  // 居中偏移
  const offsetX = (opts.canvasWidth - sceneWidthMm / opts.mmPerPixel) / 2 - bounds.minX / opts.mmPerPixel
  const offsetY = (opts.canvasHeight - sceneHeightMm / opts.mmPerPixel) / 2 - bounds.minY / opts.mmPerPixel

  // 按批次绘制（后绣的在上层）
  for (const batch of scene.batches) {
    // 绘制表面针迹
    for (const stitch of batch.stitches) {
      drawStitch(ctx, stitch, offsetX, offsetY, opts)
    }

    // 绘制结粒
    for (const knot of batch.knots) {
      drawKnot(ctx, knot, offsetX, offsetY, opts)
    }
  }
}

/**
 * 绘制单根针迹（带渐变和阴影）
 */
function drawStitch(
  ctx: CanvasRenderingContext2D,
  stitch: RenderStitch,
  offsetX: number,
  offsetY: number,
  opts: CanvasRenderOptions
): void {
  const x1 = stitch.startMm[0] / opts.mmPerPixel + offsetX
  const y1 = stitch.startMm[1] / opts.mmPerPixel + offsetY
  const x2 = stitch.endMm[0] / opts.mmPerPixel + offsetX
  const y2 = stitch.endMm[1] / opts.mmPerPixel + offsetY

  const lineWidthPx = stitch.visualWidthMm / opts.mmPerPixel

  ctx.lineCap = opts.lineCap
  ctx.lineWidth = lineWidthPx

  // 计算渐变方向（从起点到终点）
  const gradient = ctx.createLinearGradient(x1, y1, x2, y2)

  // 基础颜色
  const baseColor = stitch.color
  gradient.addColorStop(0, adjustColor(baseColor, -20))  // 起点稍暗
  gradient.addColorStop(0.5, baseColor)                     // 中间原色
  gradient.addColorStop(1, adjustColor(baseColor, -20))     // 终点稍暗

  // 绘制阴影（如果启用）
  if (opts.showShadow) {
    ctx.save()
    ctx.translate(opts.shadowOffsetPx, opts.shadowOffsetPx)
    ctx.strokeStyle = 'rgba(0,0,0,0.15)'
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    ctx.restore()
  }

  // 绘制主线
  ctx.strokeStyle = gradient
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()

  // 绘制高光带（模拟丝线光泽）
  if (lineWidthPx > 2) {
    ctx.strokeStyle = adjustColor(baseColor, 40)
    ctx.globalAlpha = 0.3
    ctx.lineWidth = lineWidthPx * 0.3
    ctx.beginPath()
    ctx.moveTo(x1, y1 - lineWidthPx * 0.15)
    ctx.lineTo(x2, y2 - lineWidthPx * 0.15)
    ctx.stroke()
    ctx.globalAlpha = 1.0
  }
}

/**
 * 绘制结粒（打籽）
 */
function drawKnot(
  ctx: CanvasRenderingContext2D,
  knot: RenderKnot,
  offsetX: number,
  offsetY: number,
  opts: CanvasRenderOptions
): void {
  const x = knot.positionMm[0] / opts.mmPerPixel + offsetX
  const y = knot.positionMm[1] / opts.mmPerPixel + offsetY
  const radiusPx = knot.knotSizeMm / opts.mmPerPixel / 2

  // 阴影
  if (opts.showShadow) {
    ctx.beginPath()
    ctx.arc(x + opts.shadowOffsetPx, y + opts.shadowOffsetPx, radiusPx, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(0,0,0,0.2)'
    ctx.fill()
  }

  // 结粒主体
  const gradient = ctx.createRadialGradient(x - radiusPx * 0.3, y - radiusPx * 0.3, radiusPx * 0.1, x, y, radiusPx)
  gradient.addColorStop(0, adjustColor(knot.color, 50))
  gradient.addColorStop(0.5, knot.color)
  gradient.addColorStop(1, adjustColor(knot.color, -30))

  ctx.beginPath()
  ctx.arc(x, y, radiusPx, 0, Math.PI * 2)
  ctx.fillStyle = gradient
  ctx.fill()
}

/**
 * 颜色亮度调整工具
 */
function adjustColor(hexColor: string, brightnessDelta: number): string {
  // 解析hex颜色
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hexColor)
  if (!result) return hexColor

  let r = parseInt(result[1], 16)
  let g = parseInt(result[2], 16)
  let b = parseInt(result[3], 16)

  r = Math.max(0, Math.min(255, r + brightnessDelta))
  g = Math.max(0, Math.min(255, g + brightnessDelta))
  b = Math.max(0, Math.min(255, b + brightnessDelta))

  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
}

/**
 * 导出当前Canvas为PNG DataURL
 */
export function exportCanvasToPNG(canvas: HTMLCanvasElement, scale: number = 1): string {
  if (scale === 1) return canvas.toDataURL('image/png')

  // 创建高分辨率画布
  const scaled = document.createElement('canvas')
  scaled.width = canvas.width * scale
  scaled.height = canvas.height * scale
  const ctx = scaled.getContext('2d')
  if (!ctx) return canvas.toDataURL('image/png')

  ctx.scale(scale, scale)
  ctx.drawImage(canvas, 0, 0)
  return scaled.toDataURL('image/png')
}
