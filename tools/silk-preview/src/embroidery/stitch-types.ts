/**
 * V3.1: 扩展针迹数据结构（StitchSegment）
 * 扩展原有 EmbroideryRegion，增加工艺与计算结果数据
 */

// ============ 针迹数据类型 ============
export interface StitchSegment {
  id: string
  regionId: string
  batchId: string
  order: number

  startMm: { x: number; y: number }
  endMm: { x: number; y: number }

  stitchType: string
  threadId: string
  kind: 'surface' | 'travel' | 'knot'

  lengthMm: number
  directionDeg: number
}

// ============ 结粒数据（打籽绣专用） ============
export interface KnotStitch {
  id: string
  regionId: string
  batchId: string
  order: number

  positionMm: { x: number; y: number }
  knotSizeMm: number      // 结粒直径
  threadId: string
}

// ============ 工艺批次 ============
export interface StitchBatch {
  id: string
  regionId: string
  name: string
  order: number           // 执行顺序
  stitchType: string
  threadId: string
  params: Record<string, number>
}

// ============ 扩展的刺绣区域 ============
export interface EmbroideryRegionV2 {
  // 原有几何数据
  id: string
  name: string
  outerPathMm: string       // SVG path（毫米坐标）
  holesMm: string[]
  areaMm2: number

  // 设计数据
  color: string
  layerId: string
  sourceImageId: string

  // 工艺数据
  stitchType: string
  directionDeg: number
  spacingMm: number        // 针距
  stitchLengthMm: number    // 针长
  batchId: string

  // 计算结果
  stitchSegments: StitchSegment[]
  knots: KnotStitch[]
  isManualEdited: boolean
  algorithmVersion: string
  seed: number             // 随机种子，保证可重复性
}

// ============ 方向场控制点 ============
export interface DirectionControlPoint {
  id: string
  positionMm: { x: number; y: number }
  angleDeg: number         // 局部丝理角度
  influenceRadiusMm: number
}

// ============ 工艺诊断结果 ============
export interface DiagnosticResult {
  regionId: string
  issues: {
    type: 'overflow' | 'tooShort' | 'tooLong' | 'zeroLength' | 'holeCrossing' | 'overlap'
    severity: 'warning' | 'error'
    message: string
    stitchId?: string
  }[]
  stats: {
    totalStitches: number
    totalLengthMm: number
    coveragePercent: number
  }
}
