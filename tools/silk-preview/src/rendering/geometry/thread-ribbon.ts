/**
 * V4.1-A03: 三维丝线几何生成器（L2默认模式）
 * 使用Three.js InstancedMesh批量渲染丝线带状几何
 * 
 * 核心技术：
 * - InstancedMesh：共享基础几何，为每根针迹提供位置/方向/颜色
 * - 带状几何：模拟丝线的宽度和弧形高度
 * - 法线计算：支持方向性光照
 */

import * as THREE from 'three'
import type { RenderSceneData, RenderStitch, RenderKnot } from '../adapter/stitch-render-adapter'
import { computeStitchTangent } from '../adapter/stitch-render-adapter.ts'

// ============ 几何参数 ============

export interface ThreadGeometryParams {
  segmentsPerThread: number   // 每根丝线的分段数（用于弧形）
  arcHeightMm: number         // 丝线弧形最大高度
  ribbonWidthMm: number       // 丝线带宽
}

export const DEFAULT_GEOMETRY_PARAMS: ThreadGeometryParams = {
  segmentsPerThread: 4,
  arcHeightMm: 0.08,
  ribbonWidthMm: 0.3,
}

// ============ 创建丝线带状几何 ============

/**
 * 创建单根丝线的带状几何（基础几何模板）
 * 使用弧形Z偏移模拟丝线贴布的自然弧度
 */
export function createThreadRibbonGeometry(params: Partial<ThreadGeometryParams> = {}): THREE.BufferGeometry {
  const p = { ...DEFAULT_GEOMETRY_PARAMS, ...params }

  const segments = p.segmentsPerThread
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    // 弧形高度：z(t) = h * sin(pi * t)
    const z = p.arcHeightMm * Math.sin(Math.PI * t)

    // 顶点在左右两侧（宽度方向）
    const xLeft = -p.ribbonWidthMm / 2
    const xRight = p.ribbonWidthMm / 2

    // 左侧顶点
    positions.push(t-.5, z, xLeft)
    normals.push(0, 1, 0)  // 法线朝上
    uvs.push(t, 0)

    // 右侧顶点
    positions.push(t-.5, z, xRight)
    normals.push(0, 1, 0)
    uvs.push(t, 1)
  }

  // 创建三角形索引
  for (let i = 0; i < segments; i++) {
    const a = i * 2
    const b = i * 2 + 1
    const c = i * 2 + 2
    const d = i * 2 + 3
    indices.push(a, b, c)
    indices.push(b, d, c)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  return geometry
}

// ============ 创建球形结粒几何 ============

/**
 * 创建结粒几何（打籽绣专用）
 */
export function createKnotGeometry(): THREE.SphereGeometry {
  return new THREE.SphereGeometry(0.15, 8, 6)  // 默认半径0.15mm
}

// ============ InstancedMesh构建器 ============

export interface ThreadMeshResult {
  threadMesh: THREE.InstancedMesh
  knotMesh: THREE.InstancedMesh | null
  instanceCount: number
  knotCount: number
}

/**
 * 将渲染场景数据转换为InstancedMesh
 */
export function buildThreadInstances(
  scene: RenderSceneData,
  baseGeometry: THREE.BufferGeometry,
  material: THREE.Material,
  mmToWorldScale: number = 0.1  // 毫米转Three.js世界单位比例
): ThreadMeshResult {
  // 收集所有表面针迹
  const surfaceStitches: RenderStitch[] = []
  const knots: RenderKnot[] = []
  const batchHeight=new Map<string,number>()

  for (const batch of scene.batches) {
    batchHeight.set(JSON.stringify([batch.regionId,batch.batchId]),Math.min(1,batchHeight.size*.025)*mmToWorldScale)
    for (const stitch of batch.stitches) {
      if (stitch.type === 'surface') {
        surfaceStitches.push(stitch)
      }
    }
    for (const knot of batch.knots) {
      knots.push(knot)
    }
  }

  // 创建实例化丝线
  const threadMesh = new THREE.InstancedMesh(baseGeometry, material, surfaceStitches.length)
  threadMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)

  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)

  for (let i = 0; i < surfaceStitches.length; i++) {
    const stitch = surfaceStitches[i]

    // 计算中点位置
    const midX = (stitch.startMm[0] + stitch.endMm[0]) / 2 * mmToWorldScale
    const midY = (stitch.startMm[1] + stitch.endMm[1]) / 2 * mmToWorldScale

    // 计算方向（Y轴对齐针迹方向）
    const tangent = computeStitchTangent(stitch)
    const angleRad = tangent.angleDeg * Math.PI / 180

    // 设置变换：位置=中点，旋转=沿Z轴，缩放=长度
    position.set(midX,batchHeight.get(JSON.stringify([stitch.regionId,stitch.batchId]))||0,midY)

    // 创建旋转四元数：将Y轴对齐到针迹方向
    const dir = new THREE.Vector3(tangent.dx, 0, tangent.dy).normalize()
    rotation.setFromAxisAngle(up,-angleRad)

    // 针迹长度
    const length = Math.sqrt(
      Math.pow(stitch.endMm[0] - stitch.startMm[0], 2) +
      Math.pow(stitch.endMm[1] - stitch.startMm[1], 2)
    ) * mmToWorldScale

    scale.set(length,mmToWorldScale*stitch.visualHeightMm/.08,mmToWorldScale*stitch.visualWidthMm/.3)

    matrix.compose(position, rotation, scale)
    threadMesh.setMatrixAt(i, matrix)

    // 设置颜色
    const color = new THREE.Color(stitch.color)
    threadMesh.setColorAt(i, color)
  }

  threadMesh.instanceMatrix.needsUpdate = true
  if (threadMesh.instanceColor) {
    threadMesh.instanceColor.needsUpdate = true
  }

  // 创建结粒实例
  let knotMesh: THREE.InstancedMesh | null = null
  if (knots.length > 0) {
    const knotGeometry = createKnotGeometry()
    const knotMaterial = material.clone()
    knotMesh = new THREE.InstancedMesh(knotGeometry, knotMaterial, knots.length)

    for (let i = 0; i < knots.length; i++) {
      const knot = knots[i]
      position.set(
        knot.positionMm[0] * mmToWorldScale,
        knot.knotSizeMm * mmToWorldScale / 2,
        knot.positionMm[1] * mmToWorldScale
      )
      scale.setScalar(knot.knotSizeMm * mmToWorldScale / 0.3)
      rotation.identity()

      matrix.compose(position, rotation, scale)
      knotMesh.setMatrixAt(i, matrix)

      const color = new THREE.Color(knot.color)
      knotMesh.setColorAt(i, color)
    }

    knotMesh.instanceMatrix.needsUpdate = true
    if (knotMesh.instanceColor) {
      knotMesh.instanceColor.needsUpdate = true
    }
  }

  return {
    threadMesh,
    knotMesh,
    instanceCount: surfaceStitches.length,
    knotCount: knots.length,
  }
}

/**
 * 局部更新单个针迹实例（不重建整个Mesh）
 */
export function updateSingleStitchInstance(
  mesh: THREE.InstancedMesh,
  instanceIndex: number,
  stitch: RenderStitch,
  mmToWorldScale: number = 0.1,
  height=0
): void {
  const midX = (stitch.startMm[0] + stitch.endMm[0]) / 2 * mmToWorldScale
  const midY = (stitch.startMm[1] + stitch.endMm[1]) / 2 * mmToWorldScale

  const tangent = computeStitchTangent(stitch)
  const dir = new THREE.Vector3(tangent.dx, 0, tangent.dy).normalize()
  const up = new THREE.Vector3(0, 1, 0)
  const rotation = new THREE.Quaternion().setFromAxisAngle(up,-Math.atan2(dir.z,dir.x))

  const length = Math.sqrt(
    Math.pow(stitch.endMm[0] - stitch.startMm[0], 2) +
    Math.pow(stitch.endMm[1] - stitch.startMm[1], 2)
  ) * mmToWorldScale

  const matrix = new THREE.Matrix4()
  matrix.compose(
    new THREE.Vector3(midX, height, midY),
    rotation,
    new THREE.Vector3(length,mmToWorldScale*stitch.visualHeightMm/.08,mmToWorldScale*stitch.visualWidthMm/.3)
  )

  mesh.setMatrixAt(instanceIndex, matrix)
  mesh.instanceMatrix.needsUpdate = true

  const color = new THREE.Color(stitch.color)
  mesh.setColorAt(instanceIndex, color)
  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true
  }
}
