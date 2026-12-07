/**
 * V4.3-C: 方向性光照系统
 * 实现各向异性反射、光源方向调节、环境光预设
 * 
 * 核心原理：
 * - 每根针迹有切线方向T（丝理方向）
 * - 光源方向L、观察方向V
 * - 各向异性高光沿T方向拉伸
 */

import * as THREE from 'three'

// ============ 光照配置 ============

export interface LightingConfig {
  // 主光源（平行光模拟自然光）
  lightDirectionDeg: number    // 光源方向角（度）
  lightElevationDeg: number    // 光源仰角（度）
  lightIntensity: number       // 0-2

  // 环境光
  ambientIntensity: number     // 0-1
  ambientColor: string

  // 各向异性参数
  anisotropyIntensity: number  // 方向性光泽强度 0-1

  // 阴影
  enableShadows: boolean
  shadowOpacity: number        // 0-1
}

export const DEFAULT_LIGHTING_CONFIG: LightingConfig = {
  lightDirectionDeg: 135,   // 从右上方照射
  lightElevationDeg: 45,    // 45度仰角
  lightIntensity: 1.2,
  ambientIntensity: 0.3,
  ambientColor: '#ffffff',
  anisotropyIntensity: 0.7,
  enableShadows: true,
  shadowOpacity: 0.3,
}

// ============ 光照预设 ============

export const LIGHTING_PRESETS: Record<string, Partial<LightingConfig>> = {
  'daylight': {
    lightDirectionDeg: 135,
    lightElevationDeg: 45,
    lightIntensity: 1.2,
    ambientIntensity: 0.35,
    ambientColor: '#f5f5f0',
  },
  'soft-window': {
    lightDirectionDeg: 90,
    lightElevationDeg: 60,
    lightIntensity: 0.9,
    ambientIntensity: 0.5,
    ambientColor: '#fffaf0',
  },
  'gallery': {
    lightDirectionDeg: 180,
    lightElevationDeg: 75,
    lightIntensity: 1.5,
    ambientIntensity: 0.2,
    ambientColor: '#ffffff',
  },
  'evening': {
    lightDirectionDeg: 45,
    lightElevationDeg: 20,
    lightIntensity: 0.7,
    ambientIntensity: 0.4,
    ambientColor: '#ffe4b5',
  },
}

// ============ 光照控制器 ============

export class LightController {
  private directionalLight: THREE.DirectionalLight
  private ambientLight: THREE.AmbientLight
  private config: LightingConfig

  constructor(scene: THREE.Scene, config: Partial<LightingConfig> = {}) {
    this.config = { ...DEFAULT_LIGHTING_CONFIG, ...config }

    // 创建平行光（主光源）
    this.directionalLight = new THREE.DirectionalLight(0xffffff, this.config.lightIntensity)
    this.directionalLight.castShadow = this.config.enableShadows

    // 配置阴影
    if (this.config.enableShadows) {
      this.directionalLight.shadow.mapSize.width = 1024
      this.directionalLight.shadow.mapSize.height = 1024
      this.directionalLight.shadow.camera.near = 0.1
      this.directionalLight.shadow.camera.far = 50
      this.directionalLight.shadow.bias = -0.001
    }

    // 创建环境光
    this.ambientLight = new THREE.AmbientLight(
      new THREE.Color(this.config.ambientColor),
      this.config.ambientIntensity
    )

    // 设置光源位置
    this.updateLightDirection()

    scene.add(this.directionalLight)
    scene.add(this.ambientLight)
  }

  /**
   * 更新光源位置（根据角度配置）
   */
  private updateLightDirection(): void {
    const dirRad = this.config.lightDirectionDeg * Math.PI / 180
    const elevRad = this.config.lightElevationDeg * Math.PI / 180

    // 计算光源位置（以绣面中心为原点）
    const distance = 10
    const x = Math.cos(dirRad) * Math.cos(elevRad) * distance
    const y = Math.sin(elevRad) * distance
    const z = Math.sin(dirRad) * Math.cos(elevRad) * distance

    this.directionalLight.position.set(x, y, z)
    this.directionalLight.target.position.set(0, 0, 0)
  }

  /**
   * 更新光照配置
   */
  updateConfig(config: Partial<LightingConfig>): void {
    this.config = { ...this.config, ...config }

    this.directionalLight.intensity = this.config.lightIntensity
    this.directionalLight.castShadow = this.config.enableShadows

    this.ambientLight.intensity = this.config.ambientIntensity
    this.ambientLight.color = new THREE.Color(this.config.ambientColor)

    this.updateLightDirection()
  }

  /**
   * 应用预设
   */
  applyPreset(presetName: string): void {
    const preset = LIGHTING_PRESETS[presetName]
    if (preset) {
      this.updateConfig(preset)
    }
  }

  /**
   * 旋转光源（交互式）
   */
  rotateLight(deltaDeg: number): void {
    this.config.lightDirectionDeg += deltaDeg
    this.updateLightDirection()
  }

  /**
   * 获取当前配置
   */
  getConfig(): LightingConfig {
    return { ...this.config }
  }

  /**
   * 清理资源
   */
  dispose(): void {
    this.directionalLight.dispose()
    this.ambientLight.dispose()
  }
}

// ============ 各向异性高光计算（自定义着色器参考） ============

/**
 * 各向异性高光的简化模型
 * 
 * Blinn-Phong基础：
 * H = normalize(L + V)
 * NdotH = dot(N, H)
 * specular = pow(NdotH, shininess)
 * 
 * 各向异性改进：
 * 引入切线方向T，将高光沿T方向拉伸
 * 对丝线来说，高光会沿纤维方向拉长
 */

export function anisotropicSpecular(
  tangent: THREE.Vector3,    // 丝理切线方向
  normal: THREE.Vector3,     // 表面法线
  lightDir: THREE.Vector3,  // 光源方向
  viewDir: THREE.Vector3,    // 观察方向
  anisotropy: number          // 各向异性强度
): number {
  // Blinn向量
  const halfVec = lightDir.clone().add(viewDir).normalize()

  // 基础镜面反射
  const NdotH = Math.max(0, normal.dot(halfVec))
  const baseSpec = Math.pow(NdotH, 32)

  // 各向异性分量：切线方向与半向量的点积
  const TdotH = Math.max(0, tangent.dot(halfVec))
  const anisotropicSpec = Math.pow(TdotH, 8) * anisotropy

  return baseSpec * (1 - anisotropy) + anisotropicSpec
}
