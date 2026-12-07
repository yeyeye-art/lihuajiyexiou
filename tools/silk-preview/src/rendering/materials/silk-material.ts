/**
 * V4.2-B: 数字丝线材质系统
 * 基于Three.js MeshPhysicalMaterial实现蚕丝视觉材质
 * 
 * 材质参数：
 * - baseColor：丝线颜色
 * - roughness：表面粗糙度（丝绸=0.3，棉线=0.8）
 * - anisotropy：各向异性强度（丝绸=0.8，棉线=0.2）
 * - sheen：光泽强度
 */

import * as THREE from 'three'

// ============ 丝线材质配置接口 ============

export interface ThreadMaterialConfig {
  id: string
  name: string

  baseColor: string
  visualWidthMm: number

  roughness: number       // 0-1
  anisotropy: number      // 0-1
  sheen: number           // 0-1

  fiberTextureStrength: number  // 细纤维纹理强度
  fiberVariation: number         // 纤维扰动强度

  validationStatus: 'visual-preset' | 'sample-calibrated'
}

// ============ 预设材质（数字视觉模型，非实物测量） ============

export const SILK_PRESET: ThreadMaterialConfig = {
  id: 'silk-6a',
  name: '蚕丝线（6A级视觉预设）',
  baseColor: '#ffffff',
  visualWidthMm: 0.3,
  roughness: 0.35,
  anisotropy: 0.75,
  sheen: 0.6,
  fiberTextureStrength: 0.3,
  fiberVariation: 0.1,
  validationStatus: 'visual-preset',
}

export const COTTON_PRESET: ThreadMaterialConfig = {
  id: 'cotton-floss',
  name: '棉线（视觉预设）',
  baseColor: '#ffffff',
  visualWidthMm: 0.35,
  roughness: 0.8,
  anisotropy: 0.15,
  sheen: 0.2,
  fiberTextureStrength: 0.6,
  fiberVariation: 0.2,
  validationStatus: 'visual-preset',
}

export const METALLIC_PRESET: ThreadMaterialConfig = {
  id: 'metallic-gold',
  name: '金属装饰线（视觉预设）',
  baseColor: '#ffd700',
  visualWidthMm: 0.25,
  roughness: 0.15,
  anisotropy: 0.9,
  sheen: 1.0,
  fiberTextureStrength: 0.1,
  fiberVariation: 0.05,
  validationStatus: 'visual-preset',
}

export const THREAD_PRESETS: Record<string, ThreadMaterialConfig> = {
  'silk-6a': SILK_PRESET,
  'cotton-floss': COTTON_PRESET,
  'metallic-gold': METALLIC_PRESET,
}

// ============ 材质创建函数 ============

/**
 * 根据配置创建Three.js物理材质
 */
export function createThreadMaterial(config: ThreadMaterialConfig): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(config.baseColor),
    roughness: config.roughness,
    metalness: 0.0,  // 丝线不是金属

    // 各向异性反射（丝绸特有的方向性光泽）
    anisotropy: config.anisotropy,
    anisotropyRotation: 0,

    // 光泽（sheen模拟丝线纤维层的柔光）
    sheen: config.sheen,
    sheenRoughness: config.roughness,
    sheenColor: new THREE.Color(config.baseColor),

    // 纹理
    // normalScale: 用于细纤维纹理
  })

  // Tangent-space ridges run in the U (stitch) direction. Fixed phases keep
  // the same stitch stable during camera movement and repeated exports.
  const size=64, pixels=new Uint8Array(size*size*4)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=2*Math.PI*x/size,v=2*Math.PI*y/size
    const slope=config.fiberTextureStrength*Math.cos(6*v+config.fiberVariation*Math.sin(u))
    const length=Math.hypot(slope,1), i=4*(y*size+x)
    pixels.set([128,Math.round(127.5*(1+slope/length)),Math.round(127.5*(1+1/length)),255],i)
  }
  const texture=new THREE.DataTexture(pixels,size,size)
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping
  texture.minFilter=THREE.LinearMipmapLinearFilter
  texture.magFilter=THREE.LinearFilter
  texture.generateMipmaps=true
  texture.needsUpdate=true
  material.normalMap=texture
  material.addEventListener('dispose',()=>texture.dispose())
  return material
}

/**
 * 更新材质参数（实时调节）
 */
export function updateThreadMaterial(
  material: THREE.MeshPhysicalMaterial,
  config: ThreadMaterialConfig
): void {
  material.color.set(config.baseColor)
  material.roughness = config.roughness
  material.anisotropy = config.anisotropy
  material.sheen = config.sheen
  material.sheenColor.set(config.baseColor)
  material.needsUpdate = true
}

/**
 * 调整丝线视觉粗细（不改变原始针迹数据）
 */
export function setThreadVisualWidth(
  material: THREE.MeshPhysicalMaterial,
  widthMm: number
): void {
  // 视觉宽度通过几何缩放实现，材质本身不变
  // 此函数用于标记当前宽度设置
  material.userData.visualWidthMm = widthMm
}

// ============ 自定义材质保存与恢复 ============

export interface MaterialLibrary {
  presets: Record<string, ThreadMaterialConfig>
  custom: Record<string, ThreadMaterialConfig>
}

export const DEFAULT_MATERIAL_LIBRARY: MaterialLibrary = {
  presets: THREAD_PRESETS,
  custom: {},
}

/**
 * 保存自定义材质
 */
export function saveCustomMaterial(
  library: MaterialLibrary,
  config: ThreadMaterialConfig
): MaterialLibrary {
  return {
    ...library,
    custom: {
      ...library.custom,
      [config.id]: config,
    },
  }
}

/**
 * 从库中获取材质配置
 */
export function getMaterialConfig(
  library: MaterialLibrary,
  materialId: string
): ThreadMaterialConfig | null {
  return library.custom[materialId] || library.presets[materialId] || null
}
