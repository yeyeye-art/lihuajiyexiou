/**
 * V4.5-F: 三维预览工作台场景管理
 * 管理Three.js场景、相机、渲染循环
 */

import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { RenderSceneData } from '../adapter/stitch-render-adapter'
import { buildThreadInstances, createThreadRibbonGeometry, updateSingleStitchInstance } from '../geometry/thread-ribbon'
import { createThreadMaterial } from '../materials/silk-material'
import { LightController } from '../lighting/light-controller'
import type { LightingConfig } from '../lighting/light-controller'
import type { ThreadMaterialConfig } from '../materials/silk-material'
import { SILK_PRESET } from '../materials/silk-material'

// ============ 场景配置 ============

export interface SceneConfig {
  mmToWorldScale: number     // 毫米转世界单位
  enableShadows: boolean
  backgroundColor: string
  transparentBackground: boolean
}

export const DEFAULT_SCENE_CONFIG: SceneConfig = {
  mmToWorldScale: 0.05,      // 1mm = 0.05世界单位
  enableShadows: true,
  backgroundColor: '#faf8f3',
  transparentBackground: false,
}

// ============ 绣面场景类 ============

export class EmbroideryScene {
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private controls: OrbitControls
  private lightController: LightController

  private threadMesh: THREE.InstancedMesh | null = null
  private knotMesh: THREE.InstancedMesh | null = null
  private baseGeometry: THREE.BufferGeometry | null = null
  private material: THREE.MeshPhysicalMaterial | null = null

  private config: SceneConfig
  private animationId: number | null = null
  private disposed: boolean = false
  private previous?:RenderSceneData
  private previousMaterial=''
  private detail=4

  constructor(
    canvas: HTMLCanvasElement,
    config: Partial<SceneConfig> = {}
  ) {
    this.config = { ...DEFAULT_SCENE_CONFIG, ...config }

    // 初始化渲染器
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
    })
    this.renderer.setPixelRatio(window.devicePixelRatio)
    this.renderer.setSize(canvas.width, canvas.height,false)
    this.renderer.shadowMap.enabled = this.config.enableShadows
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    // 颜色空间
    this.renderer.outputColorSpace = THREE.SRGBColorSpace

    // 初始化场景
    this.scene = new THREE.Scene()
    if (!this.config.transparentBackground) {
      this.scene.background = new THREE.Color(this.config.backgroundColor)
    }

    // 初始化相机
    this.camera = new THREE.PerspectiveCamera(
      45,
      canvas.width / canvas.height,
      0.1,
      1000
    )
    this.camera.position.set(0, 8, 8)
    this.camera.lookAt(0, 0, 0)

    // 轨道控制器
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.05
    this.controls.maxPolarAngle = Math.PI / 2  // 不能转到绣面下方
    this.controls.minDistance = 2
    this.controls.maxDistance = 30

    // 光照
    this.lightController = new LightController(this.scene)

    // 创建底布（简单平面）
    this.createFabricBase()
  }

  /**
   * 创建底布平面
   */
  private createFabricBase(): void {
    const fabricGeometry = new THREE.PlaneGeometry(20, 20)
    const fabricMaterial = new THREE.MeshStandardMaterial({
      color: '#f5f0e8',
      roughness: 0.9,
      metalness: 0,
    })
    const fabric = new THREE.Mesh(fabricGeometry, fabricMaterial)
    fabric.name='fabric'
    fabric.rotation.x = -Math.PI / 2
    fabric.position.y = -0.01  // 稍微在丝线下方
    fabric.receiveShadow = true
    this.scene.add(fabric)
  }

  setDisplay(color:string,frame:string,quality:number,weave='silk'){
    const detail=quality<1?2:quality>2?12:quality>1?8:4
    if(this.threadMesh && detail!==this.detail){
      const g=createThreadRibbonGeometry({segmentsPerThread:detail})
      this.threadMesh.geometry=g;this.baseGeometry?.dispose();this.baseGeometry=g
    }
    this.detail=detail
    const cloth=this.scene.getObjectByName('fabric') as THREE.Mesh<THREE.PlaneGeometry,THREE.MeshStandardMaterial>
    cloth.visible=frame!=='transparent'
    cloth.material.color.set(color)
    if(cloth.userData.weave!==weave){
      cloth.material.map?.dispose()
      const n=32, pixels=new Uint8Array(n*n*4)
      for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        const warp=Math.cos(x*2*Math.PI/n),weft=Math.cos(y*2*Math.PI/n)
        const v=Math.round(240+(weave==='linen'?12:5)*(warp*.6+weft*.4))
        pixels.set([v,v,v,255],4*(y*n+x))
      }
      const texture=new THREE.DataTexture(pixels,n,n)
      texture.wrapS=texture.wrapT=THREE.RepeatWrapping
      texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter
      texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true
      const repeats=20/this.config.mmToWorldScale/(weave==='linen'?.8:.35)
      texture.repeat.set(repeats,repeats);cloth.material.map=texture;cloth.material.bumpMap=texture
      cloth.material.bumpScale=weave==='linen'?.003:.0008;cloth.material.roughness=weave==='linen'?.95:.65
      cloth.material.needsUpdate=true;cloth.userData.weave=weave
    }
    this.scene.background=cloth.visible?new THREE.Color(this.config.backgroundColor):null
    this.renderer.setClearAlpha(cloth.visible?1:0)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,quality))
    this.renderer.shadowMap.enabled=quality>=1
    const previous=this.scene.getObjectByName('frame') as THREE.Mesh|undefined
    if(previous){this.scene.remove(previous);previous.geometry.dispose();(previous.material as THREE.Material).dispose()}
    if(frame==='round'||frame==='square'){
      const radius=this.workRadius
      const geometry=frame==='round'?new THREE.TorusGeometry(radius,.05,8,96):
        new THREE.TorusGeometry(radius*1.38,.05,8,4)
      const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:'#896541',roughness:.62}))
      mesh.name='frame';mesh.rotation.x=-Math.PI/2
      if(frame==='square')mesh.rotateZ(Math.PI/4)
      mesh.position.copy(this.controls.target);mesh.position.y=.03;this.scene.add(mesh)
    }
  }
  private workRadius=1

  /**
   * 加载渲染场景数据
   */
  loadScene(sceneData: RenderSceneData, materialConfig?: ThreadMaterialConfig): void {
    const materialKey=JSON.stringify(materialConfig||SILK_PRESET),old=this.previous
    this.previous=sceneData
    if(this.threadMesh && old && this.previousMaterial===materialKey && !sceneData.totalKnots && !old.totalKnots &&
      old.batches.length===sceneData.batches.length && old.batches.every((b,i)=>b.batchId===sceneData.batches[i].batchId && b.regionId===sceneData.batches[i].regionId && b.stitches.length===sceneData.batches[i].stitches.length)){
      let index=0
      for(let j=0;j<sceneData.batches.length;j++){
        const batch=sceneData.batches[j]
        for(let k=0;k<batch.stitches.length;k++){
          const s=batch.stitches[k],p=old.batches[j].stitches[k]
          if(s.type!=='surface')continue
          if(s.startMm[0]!==p.startMm[0]||s.startMm[1]!==p.startMm[1]||s.endMm[0]!==p.endMm[0]||s.endMm[1]!==p.endMm[1]||s.color!==p.color||s.visualWidthMm!==p.visualWidthMm)
            updateSingleStitchInstance(this.threadMesh,index,s,this.config.mmToWorldScale,Math.min(1,j*.025)*this.config.mmToWorldScale)
          index++
        }
      }
      this.threadMesh.computeBoundingSphere()
      return
    }
    this.previousMaterial=materialKey
    // 清理旧资源
    this.disposeThreadMeshes()

    // 创建基础几何
    this.baseGeometry = createThreadRibbonGeometry({segmentsPerThread:this.detail})

    // 创建材质
    this.material = createThreadMaterial(materialConfig || SILK_PRESET)

    // 构建实例化丝线
    const result = buildThreadInstances(
      sceneData,
      this.baseGeometry,
      this.material,
      this.config.mmToWorldScale
    )

    this.threadMesh = result.threadMesh
    this.knotMesh = result.knotMesh

    this.threadMesh.castShadow = true
    this.threadMesh.receiveShadow = true
    this.scene.add(this.threadMesh)

    if (this.knotMesh) {
      this.knotMesh.castShadow = true
      this.scene.add(this.knotMesh)
    }

    // 自动调整相机位置以适应绣面大小
    this.frameCameraToBounds(sceneData.bounds)
  }

  /**
   * 调整相机以适应绣面边界
   */
  private frameCameraToBounds(bounds: { minX: number; minY: number; maxX: number; maxY: number }): void {
    const width = (bounds.maxX - bounds.minX) * this.config.mmToWorldScale
    const depth = (bounds.maxY - bounds.minY) * this.config.mmToWorldScale
    const centerX = (bounds.minX + bounds.maxX) / 2 * this.config.mmToWorldScale
    const centerZ = (bounds.minY + bounds.maxY) / 2 * this.config.mmToWorldScale

    this.controls.target.set(centerX, 0, centerZ)

    // 相机距离根据绣面大小调整
    const maxDim = Math.max(width, depth)
    this.workRadius=Math.max(.4,Math.hypot(width,depth)*.55)
    const fabric=this.scene.getObjectByName('fabric')
    if(fabric){fabric.position.x=centerX;fabric.position.z=centerZ}
    const distance = Math.max(5, maxDim * 1.5)
    this.controls.maxDistance=Math.max(30,distance*4)
    this.camera.far=Math.max(1000,distance*8)
    this.camera.updateProjectionMatrix()
    this.camera.position.set(centerX, distance * 0.7, centerZ + distance)
  }

  /**
   * 开始渲染循环
   */
  startRenderLoop(): void {
    const animate = () => {
      if (this.disposed) return
      this.animationId = requestAnimationFrame(animate)
      this.controls.update()
      this.renderer.render(this.scene, this.camera)
    }
    animate()
  }

  reveal(fraction:number){
    for(const mesh of [this.threadMesh,this.knotMesh])if(mesh)mesh.count=Math.floor(mesh.instanceMatrix.count*fraction)
  }

  /**
   * 更新光照配置
   */
  updateLighting(config: Partial<LightingConfig>): void {
    this.lightController.updateConfig(config)
  }

  /**
   * 应用光照预设
   */
  applyLightingPreset(presetName: string): void {
    this.lightController.applyPreset(presetName)
  }

  /**
   * 设置视图角度
   */
  setView(viewName: 'front' | 'oblique' | 'top'): void {
    const target = this.controls.target.clone()
    switch (viewName) {
      case 'front':
        this.camera.position.set(target.x, 1, target.z + 10)
        break
      case 'oblique':
        this.camera.position.set(target.x + 5, 6, target.z + 5)
        break
      case 'top':
        this.camera.position.set(target.x, 12, target.z + 0.01)
        break
    }
    this.controls.update()
  }
  cameraState(){return {position:this.camera.position.toArray(),target:this.controls.target.toArray()}}
  restoreCamera(state?:{position:number[];target:number[]}){
    if(!state||![state.position,state.target].every(a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite)))return
    this.camera.position.fromArray(state.position);this.controls.target.fromArray(state.target);this.controls.update()
  }
  resize(w:number,h:number){
    if(w<=0||h<=0)return
    this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix()
  }

  /**
   * 导出高清图像
   */
  exportImage(width: number, height: number): string {
    // 临时调整渲染器尺寸
    const oldWidth = this.renderer.getSize(new THREE.Vector2()).x
    const oldHeight = this.renderer.getSize(new THREE.Vector2()).y

    const ratio=this.renderer.getPixelRatio()
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.render(this.scene, this.camera)

    const dataURL = this.renderer.domElement.toDataURL('image/png')

    // 恢复原始尺寸
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(oldWidth, oldHeight, false)
    this.camera.aspect = oldWidth / oldHeight
    this.camera.updateProjectionMatrix()

    return dataURL
  }

  /**
   * 清理丝线Mesh资源
   */
  private disposeThreadMeshes(): void {
    if (this.threadMesh) {
      this.scene.remove(this.threadMesh)
      this.threadMesh.dispose()
      this.threadMesh = null
    }
    if (this.knotMesh) {
      this.scene.remove(this.knotMesh)
      this.knotMesh.dispose()
      this.knotMesh.geometry.dispose()
      const materials=Array.isArray(this.knotMesh.material)?this.knotMesh.material:[this.knotMesh.material]
      materials.forEach(m=>m.dispose())
      this.knotMesh = null
    }
    if (this.baseGeometry) {
      this.baseGeometry.dispose()
      this.baseGeometry = null
    }
    if (this.material) {
      this.material.dispose()
      this.material = null
    }
  }

  /**
   * 释放所有资源
   */
  dispose(): void {
    this.disposed = true

    if (this.animationId) {
      cancelAnimationFrame(this.animationId)
    }

    this.disposeThreadMeshes()
    this.lightController.dispose()
    this.controls.dispose()
    const fabric=this.scene.getObjectByName('fabric') as THREE.Mesh<THREE.PlaneGeometry,THREE.MeshStandardMaterial>
    fabric?.material.map?.dispose()
    this.scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose()}})
    this.renderer.dispose()
    this.scene.clear()
  }
}
