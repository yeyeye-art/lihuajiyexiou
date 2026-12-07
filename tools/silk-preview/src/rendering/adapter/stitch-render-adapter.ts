/**
 * V4.1-A01: StitchPlan渲染适配器
 * 将工艺引擎生成的针迹数据转换为统一的渲染对象
 * 
 * 核心原则：
 * - 不修改原始针迹坐标，只增加视觉属性
 * - 区分表面针迹/过线/结粒
 * - 毫米坐标到渲染坐标转换
 */

import type { EmbroideryRegionV2, StitchSegment, KnotStitch } from '../../embroidery/stitch-types'

// ============ 渲染对象接口 ============

export interface RenderStitch {
  stitchId: string
  regionId: string
  batchId: string

  startMm: [number, number]
  endMm: [number, number]

  color: string
  visualWidthMm: number
  visualHeightMm: number

  materialId: string
  order: number

  type: 'surface' | 'travel' | 'knot'
}

export interface RenderKnot {
  knotId: string
  regionId: string
  batchId: string
  positionMm: [number, number]
  knotSizeMm: number
  color: string
  materialId: string
  order: number
}

export interface RenderBatch {
  batchId: string
  regionId: string
  name: string
  order: number
  threadColor: string
  stitches: RenderStitch[]
  knots: RenderKnot[]
}

export interface RenderSceneData {
  batches: RenderBatch[]
  totalStitches: number
  totalKnots: number
  bounds: {
    minX: number
    minY: number
    maxX: number
    maxY: number
  }
}

// ============ 默认视觉参数 ============

export interface VisualParams {
  threadWidthMm: number      // 丝线视觉宽度（默认0.3mm = 30丝）
  threadHeightMm: number     // 丝线视觉高度（默认0.08mm）
  showTravelStitches: boolean // 是否显示过线（默认隐藏背面过线）
}

export const DEFAULT_VISUAL_PARAMS: VisualParams = {
  threadWidthMm: 0.3,
  threadHeightMm: 0.08,
  showTravelStitches: false,
}

// ============ 适配器主函数 ============

/**
 * 将EmbroideryRegionV2数组转换为渲染场景数据
 */
export function adaptRegionsToRenderScene(
  regions: EmbroideryRegionV2[],
  visualParams: Partial<VisualParams> = {}
): RenderSceneData {
  const params = { ...DEFAULT_VISUAL_PARAMS, ...visualParams }

  const batches: RenderBatch[] = []
  let totalStitches = 0
  let totalKnots = 0
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const region of regions) {

    // 按batchId分组
    const batchMap = new Map<string, RenderStitch[]>()
    const knotMap = new Map<string, RenderKnot[]>()

    for (const seg of region.stitchSegments) {
      // 过滤过线（背面连接）——默认不显示
      if (seg.kind === 'travel' && !params.showTravelStitches) continue

      const renderStitch: RenderStitch = {
        stitchId: seg.id,
        regionId: seg.regionId,
        batchId: seg.batchId,
        startMm: [seg.startMm.x, seg.startMm.y],
        endMm: [seg.endMm.x, seg.endMm.y],
        color: region.color, // 针迹颜色取自区域颜色
        visualWidthMm: params.threadWidthMm,
        visualHeightMm: params.threadHeightMm,
        materialId: 'silk-default',
        order: seg.order,
        type: seg.kind,
      }

      if (!batchMap.has(seg.batchId)) {
        batchMap.set(seg.batchId, [])
      }
      batchMap.get(seg.batchId)!.push(renderStitch)
      totalStitches++

      // 更新边界
      minX = Math.min(minX, seg.startMm.x, seg.endMm.x)
      maxX = Math.max(maxX, seg.startMm.x, seg.endMm.x)
      minY = Math.min(minY, seg.startMm.y, seg.endMm.y)
      maxY = Math.max(maxY, seg.startMm.y, seg.endMm.y)
    }

    for (const knot of region.knots) {
      const renderKnot: RenderKnot = {
        knotId: knot.id,
        regionId: knot.regionId,
        batchId: knot.batchId,
        positionMm: [knot.positionMm.x, knot.positionMm.y],
        knotSizeMm: knot.knotSizeMm,
        color: region.color,
        materialId: 'silk-default',
        order: knot.order,
      }

      if (!knotMap.has(knot.batchId)) {
        knotMap.set(knot.batchId, [])
      }
      knotMap.get(knot.batchId)!.push(renderKnot)
      totalKnots++

      minX = Math.min(minX, knot.positionMm.x)
      maxX = Math.max(maxX, knot.positionMm.x)
      minY = Math.min(minY, knot.positionMm.y)
      maxY = Math.max(maxY, knot.positionMm.y)
    }

    // 创建设批量
    for (const batchId of new Set([...batchMap.keys(),...knotMap.keys()])) {
      const stitches=batchMap.get(batchId)||[]
      batches.push({
        batchId,
        regionId: region.id,
        name: `${region.name}`,
        order: 0, // 按order排序
        threadColor: region.color,
        stitches,
        knots: knotMap.get(batchId) || [],
      })
    }
  }

  // 如果没有任何针迹，返回空边界
  if (!isFinite(minX)) {
    minX = 0; minY = 0; maxX = 100; maxY = 100
  }

  // 按batch order排序
  batches.sort((a, b) => a.order - b.order)

  return {
    batches,
    totalStitches,
    totalKnots,
    bounds: { minX, minY, maxX, maxY },
  }
}

/**
 * 计算针迹切线方向（用于丝理方向和材质计算）
 */
export function computeStitchTangent(stitch: RenderStitch): { dx: number; dy: number; angleDeg: number } {
  const dx = stitch.endMm[0] - stitch.startMm[0]
  const dy = stitch.endMm[1] - stitch.startMm[1]
  const len = Math.sqrt(dx * dx + dy * dy)
  if (len < 1e-6) return { dx: 0, dy: 1, angleDeg: 90 }

  const nx = dx / len
  const ny = dy / len
  const angleDeg = Math.atan2(ny, nx) * 180 / Math.PI

  return { dx: nx, dy: ny, angleDeg }
}

/**
 * 局部更新：只更新受影响的区域
 */
export function updateRegionInScene(
  existingScene: RenderSceneData,
  updatedRegion: EmbroideryRegionV2,
  visualParams: Partial<VisualParams> = {}
): RenderSceneData {
  // 移除旧的区域数据
  const filteredBatches = existingScene.batches.filter(b => b.regionId !== updatedRegion.id)

  // 重新适配该区域
  const newScene = adaptRegionsToRenderScene([updatedRegion], visualParams)
  const bounds={...newScene.bounds}
  if(!newScene.totalStitches&&!newScene.totalKnots){
    bounds.minX=bounds.minY=Infinity;bounds.maxX=bounds.maxY=-Infinity
  }
  function include([x,y]:[number,number]){
    bounds.minX=Math.min(bounds.minX,x);bounds.maxX=Math.max(bounds.maxX,x)
    bounds.minY=Math.min(bounds.minY,y);bounds.maxY=Math.max(bounds.maxY,y)
  }
  for(const b of filteredBatches){for(const s of b.stitches){include(s.startMm);include(s.endMm)}for(const k of b.knots)include(k.positionMm)}

  return {
    batches: [...filteredBatches, ...newScene.batches],
    totalStitches: filteredBatches.reduce((s, b) => s + b.stitches.length, 0) + newScene.totalStitches,
    totalKnots: filteredBatches.reduce((s, b) => s + b.knots.length, 0) + newScene.totalKnots,
    bounds: Number.isFinite(bounds.minX)?bounds:newScene.bounds,
  }
}
