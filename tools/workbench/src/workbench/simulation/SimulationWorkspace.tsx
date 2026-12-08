/**
 * V4.5-F+G: 丝线仿真工作台
 * 左侧渲染对象列表 / 中央3D预览 / 右侧材质光照底布控制
 */

import { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import {renderSceneToCanvas} from '../../rendering/geometry/canvas-renderer'
import {useProjectStore} from '../../store/projectStore'
import type { EmbroideryRegionV2 } from '../../embroidery/stitch-types'
import {
  adaptRegionsToRenderScene,
  type RenderSceneData,
} from '../../rendering/adapter/stitch-render-adapter'
import { EmbroideryScene } from '../../rendering/scene/embroidery-scene'
import {
  SILK_PRESET, COTTON_PRESET, METALLIC_PRESET,
  type ThreadMaterialConfig,
} from '../../rendering/materials/silk-material'
import type { LightingConfig } from '../../rendering/lighting/light-controller'
import { LIGHTING_PRESETS } from '../../rendering/lighting/light-controller'

interface SimulationWorkspaceProps {
  regions: EmbroideryRegionV2[]
}

export function SimulationWorkspace({ regions }: SimulationWorkspaceProps) {
  const saved=(useProjectStore.getState().project as {silkView?:{material:ThreadMaterialConfig;lighting:Partial<LightingConfig>;preset:string;view:'front'|'oblique'|'top'}}|null)?.silkView
  const [flat,setFlat]=useState(false),[fraction,setFraction]=useState(1),[playing,play]=useState(false)
  const fallback=useRef<HTMLCanvasElement>(null)
  const initialCamera=useRef((saved as {camera?:{position:number[];target:number[]}}|undefined)?.camera)
  const initialDisplay=(saved as {display?:{cloth:string;frame:string;quality:number}}|undefined)?.display
  const [cloth,setCloth]=useState(initialDisplay?.cloth||'#f5f0e8'),[frame,setFrame]=useState(initialDisplay?.frame||'plain'),[quality,setQuality]=useState(initialDisplay?.quality||1)
  const [isolated,isolate]=useState(''),[batch,pickBatch]=useState('')
  const [weave,setWeave]=useState((initialDisplay as {weave?:string}|undefined)?.weave||'silk')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<EmbroideryScene | null>(null)

  // 状态
  const [activeMaterial, setActiveMaterial] = useState<string>(saved?.material?.id||'silk-6a')
  const [materialParams, setMaterialParams] = useState<ThreadMaterialConfig>({...SILK_PRESET,...saved?.material})
  const [lightingConfig, setLightingConfig] = useState<Partial<LightingConfig>>(saved?.lighting||{})
  const [selectedPreset, setSelectedPreset] = useState<string>(saved?.preset||'daylight')
  const [viewMode, setViewMode] = useState<'front' | 'oblique' | 'top'>(saved?.view||'oblique')
  const [exportSize, setExportSize] = useState<number>(2048)
  const [sceneStats, setSceneStats] = useState<{ stitches: number; knots: number }>({ stitches: 0, knots: 0 })

  // 初始化Three.js场景
  useEffect(() => {
    if (!canvasRef.current || flat) return

    const canvas=canvasRef.current
    const lost=(e:Event)=>{e.preventDefault();setFlat(true)}
    let scene:EmbroideryScene
    try{scene = new EmbroideryScene(canvas, {
      mmToWorldScale: 0.05,
      backgroundColor: '#faf8f3',
    })}catch{setFlat(true);return}
    canvas.addEventListener('webglcontextlost',lost)
    const observer=new ResizeObserver(([entry])=>scene.resize(Math.round(entry.contentRect.width),Math.round(entry.contentRect.height)))
    observer.observe(canvas)
    sceneRef.current = scene
    scene.startRenderLoop()

    return () => {
      canvas.removeEventListener('webglcontextlost',lost)
      observer.disconnect()
      scene.dispose()
      sceneRef.current = null
    }
  }, [flat])

  const data=useMemo(()=>adaptRegionsToRenderScene(regions.filter(r=>!isolated||r.id===isolated).map(r=>!batch?r:{...r,stitchSegments:r.stitchSegments.filter(s=>s.batchId===batch),knots:r.knots.filter(k=>k.batchId===batch)}),{threadWidthMm:materialParams.visualWidthMm}),[regions,materialParams.visualWidthMm,isolated,batch])
  function drawFlat(canvas:HTMLCanvasElement){
    const ctx=canvas.getContext('2d')!
    let left=Math.floor(data.totalStitches*fraction)
    const batches=data.batches.map(b=>{const stitches=b.stitches.slice(0,left);left-=stitches.length;return {...b,stitches}})
    renderSceneToCanvas(ctx,{...data,batches},{canvasWidth:canvas.width,canvasHeight:canvas.height,mmPerPixel:Math.max(.001,(data.bounds.maxX-data.bounds.minX)/(canvas.width*.9),(data.bounds.maxY-data.bounds.minY)/(canvas.height*.9))})
    if(frame!=='transparent'){
      ctx.save();ctx.globalCompositeOperation='destination-over';ctx.fillStyle=cloth;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore()
      ctx.strokeStyle='#896541';ctx.lineWidth=canvas.width*.015
      if(frame==='round'){ctx.beginPath();ctx.arc(canvas.width/2,canvas.height/2,Math.min(canvas.width,canvas.height)*.48,0,2*Math.PI);ctx.stroke()}
      if(frame==='square')ctx.strokeRect(ctx.lineWidth,ctx.lineWidth,canvas.width-2*ctx.lineWidth,canvas.height-2*ctx.lineWidth)
    }
  }
  useEffect(()=>{if(flat && fallback.current)drawFlat(fallback.current)},[flat,data,fraction,cloth,frame])
  useEffect(()=>{if(!playing)return;const t=setInterval(()=>setFraction(v=>Math.min(1,v+.015)),60);return ()=>clearInterval(t)},[playing])
  useEffect(()=>{if(fraction===1)play(false)},[fraction])

  // 加载针迹数据
  useEffect(() => {
    sceneRef.current?.loadScene(data,materialParams)
    setSceneStats({ stitches:data.totalStitches, knots:data.totalKnots })
  }, [data,materialParams,flat])
  useEffect(()=>sceneRef.current?.reveal(fraction),[fraction,data,materialParams,flat])
  useEffect(()=>sceneRef.current?.setDisplay(cloth,frame,quality,weave),[cloth,frame,quality,weave,flat,data,materialParams])

  // 更新光照
  useEffect(() => {
    if (!sceneRef.current) return
    sceneRef.current.updateLighting(lightingConfig)
  }, [lightingConfig])

  // 更新视图
  useEffect(() => {
    if (!sceneRef.current) return
    sceneRef.current.setView(viewMode)
    if(initialCamera.current){sceneRef.current.restoreCamera(initialCamera.current);initialCamera.current=undefined}
  }, [viewMode])

  // 材质预设切换
  const handleMaterialChange = useCallback((materialId: string) => {
    setActiveMaterial(materialId)
    switch (materialId) {
      case 'silk-6a':
        setMaterialParams(SILK_PRESET)
        break
      case 'cotton-floss':
        setMaterialParams(COTTON_PRESET)
        break
      case 'metallic-gold':
        setMaterialParams(METALLIC_PRESET)
        break
    }
  }, [])

  // 光照预设切换
  const handleLightingPreset = useCallback((presetName: string) => {
    setSelectedPreset(presetName)
    const preset = LIGHTING_PRESETS[presetName]
    if (preset) {
      setLightingConfig(preset)
    }
  }, [])

  // 导出图像
  const handleExport = useCallback(() => {
    const surface=document.createElement('canvas')
    surface.width=surface.height=exportSize
    if(flat)drawFlat(surface)
    const dataURL = flat?surface.toDataURL():sceneRef.current?.exportImage(exportSize, exportSize)
    if(!dataURL)return
    const link = document.createElement('a')
    link.download = `lihuaji-simulation-${exportSize}px.png`
    link.href = dataURL
    link.click()
  }, [exportSize,flat,data,fraction,cloth,frame])

  return (
    <div className="silk-workspace" style={{ display: 'flex',height:'100%',width:'100%',minWidth:0, background: '#f5f3ef' }}>
      <style>{`.silk-workspace label{display:block}.silk-workspace>div{min-width:0}@media(max-width:720px){.silk-workspace{display:grid!important;grid-template-columns:1fr;grid-template-rows:minmax(250px,45vh) auto auto;overflow:auto;align-content:start}.silk-workspace>div{box-sizing:border-box;width:100%!important;overflow:visible!important}.silk-workspace>div:nth-of-type(2){grid-row:1}.silk-workspace>div:first-of-type{max-height:8rem;overflow:auto!important}}`}</style>
      {/* 左侧：渲染对象列表 */}
      <div style={{ width: '200px', padding: '12px', borderRight: '1px solid #e0ddd5', overflow: 'auto' }}>
        <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: '#333' }}>绣面对象</h4>
        <div style={{ fontSize: '11px', color: '#666', marginBottom: '12px' }}>
          针迹: {sceneStats.stitches}<br />
          结粒: {sceneStats.knots}
        </div>
        {regions.map((region) => (
          <div
            key={region.id}
            style={{
              padding: '6px 8px',
              marginBottom: '4px',
              background: '#fff',
              borderRadius: '4px',
              fontSize: '11px',
              borderLeft: `3px solid ${region.color}`,
            }}
          >
            {region.name} ({region.stitchType})
            <div style={{ color: '#999', fontSize: '10px' }}>
              {region.stitchSegments.length}针
            </div>
          </div>
        ))}
      </div>

      {/* 中央：3D预览画布 */}
      <div style={{ flex: 1, position: 'relative' }}>
        {flat?<canvas key="flat" ref={fallback} width={800} height={600} aria-label="二维针迹预览" style={{width:'100%',objectFit:'contain'}}/>:<canvas
          key="gpu" ref={canvasRef}
          width={800}
          height={600}
          style={{ width: '100%', height: '100%', display: 'block' }}
        />}

        {/* 视图切换按钮 */}
        <div style={{
          position: 'absolute', top: '12px', left: '50%', transform: 'translateX(-50%)',
          display: 'flex', gap: '4px',
        }}>
          {(['front', 'oblique', 'top'] as const).map((view) => (
            <button
              key={view}
              onClick={() => setViewMode(view)}
              style={{
                padding: '4px 12px', fontSize: '11px',
                background: viewMode === view ? '#3a7d5c' : '#fff',
                color: viewMode === view ? '#fff' : '#333',
                border: '1px solid #ccc', borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              {view === 'front' ? '正视' : view === 'oblique' ? '斜视' : '俯视'}
            </button>
          ))}
        </div>
      </div>

      {/* 右侧：控制面板 */}
      <div style={{ width: '240px', padding: '12px', borderLeft: '1px solid #e0ddd5', overflow: 'auto' }}>
        {/* 材质控制 */}
        <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: '#333' }}>丝线材质</h4>
        <select
          value={activeMaterial}
          onChange={(e) => handleMaterialChange(e.target.value)}
          style={{ width: '100%', marginBottom: '8px', fontSize: '12px' }}
        >
          <option value="silk-6a">蚕丝线（6A级视觉预设）</option>
          <option value="cotton-floss">棉线（视觉预设）</option>
          <option value="metallic-gold">金属装饰线</option>
        </select>

        <div style={{ marginBottom: '12px' }}>
          <label style={{ fontSize: '11px', color: '#666' }}>
            粗糙度: {materialParams.roughness.toFixed(2)}
          </label>
          <input
            type="range" min="0" max="1" step="0.05"
            value={materialParams.roughness}
            onChange={(e) => setMaterialParams({
              ...materialParams,
              roughness: parseFloat(e.target.value),
            })}
            style={{ width: '100%' }}
          />
        </div>

        <div style={{ marginBottom: '12px' }}>
          <label style={{ fontSize: '11px', color: '#666' }}>
            各向异性: {materialParams.anisotropy.toFixed(2)}
          </label>
          <input
            type="range" min="0" max="1" step="0.05"
            value={materialParams.anisotropy}
            onChange={(e) => setMaterialParams({
              ...materialParams,
              anisotropy: parseFloat(e.target.value),
            })}
            style={{ width: '100%' }}
          />
        </div>

        <div style={{ marginBottom: '16px' }}>
          <label style={{ fontSize: '11px', color: '#666' }}>
            光泽: {materialParams.sheen.toFixed(2)}
          </label>
          <input
            type="range" min="0" max="1" step="0.05"
            value={materialParams.sheen}
            onChange={(e) => setMaterialParams({
              ...materialParams,
              sheen: parseFloat(e.target.value),
            })}
            style={{ width: '100%' }}
          />
        </div>

        {/* 光照控制 */}
        <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: '#333' }}>光照</h4>
        <select
          value={selectedPreset}
          onChange={(e) => handleLightingPreset(e.target.value)}
          style={{ width: '100%', marginBottom: '8px', fontSize: '12px' }}
        >
          <option value="daylight">自然光</option>
          <option value="soft-window">柔光窗光</option>
          <option value="gallery">展厅射灯</option>
          <option value="evening">傍晚暖光</option>
        </select>

        <div style={{ marginBottom: '12px' }}>
          <label style={{ fontSize: '11px', color: '#666' }}>
            光源角度: {lightingConfig.lightDirectionDeg ?? 135}°
          </label>
          <input
            type="range" min="0" max="360" step="5"
            value={lightingConfig.lightDirectionDeg ?? 135}
            onChange={(e) => setLightingConfig({
              ...lightingConfig,
              lightDirectionDeg: parseFloat(e.target.value),
            })}
            style={{ width: '100%' }}
          />
        </div>

        {/* 导出 */}
        <label>区域<select value={isolated} onChange={e=>{isolate(e.target.value);pickBatch('')}}><option value="">全部</option>{regions.map(r=><option value={r.id} key={r.id}>{r.name}</option>)}</select></label>
        <label>批次<select value={batch} onChange={e=>pickBatch(e.target.value)}><option value="">全部</option>{Array.from(new Set(regions.filter(r=>!isolated||r.id===isolated).flatMap(r=>r.stitchSegments.map(s=>s.batchId)))).map(id=><option key={id}>{id}</option>)}</select></label>
        <label>丝线宽度 mm<input type="number" min=".05" max="2" step=".05" value={materialParams.visualWidthMm} onChange={e=>setMaterialParams({...materialParams,visualWidthMm:Math.min(2,Math.max(.05,+e.target.value))})}/></label>
        <label>光源强度<input type="number" min="0" max="2" step=".1" value={lightingConfig.lightIntensity??1.2} onChange={e=>setLightingConfig({...lightingConfig,lightIntensity:Math.max(0,Math.min(2,+e.target.value))})}/></label>
        <label>底布颜色<input type="color" value={cloth} onChange={e=>setCloth(e.target.value)}/></label>
        <label>底布组织<select value={weave} onChange={e=>setWeave(e.target.value)}><option value="silk">细绢</option><option value="linen">粗麻</option></select></label>
        <label>装裱<select value={frame} onChange={e=>setFrame(e.target.value)}><option value="plain">底布</option><option value="round">圆绷</option><option value="square">方框</option><option value="transparent">透明底</option></select></label>
        <label>显示画质<select value={quality} onChange={e=>setQuality(+e.target.value)}>{[[.75,'流畅'],[1,'标准'],[2,'高清'],[3,'微观']].map(([n,label])=><option key={n} value={n}>{label}</option>)}</select></label>
        <button onClick={()=>setFlat(!flat)}>{flat?'尝试三维预览':'切换二维预览'}</button>
        <label>针序<input type="range" min="0" max="1" step=".001" value={fraction} onChange={e=>{play(false);setFraction(+e.target.value)}}/></label>
        <button onClick={()=>{if(fraction===1)setFraction(0);play(!playing)}}>{playing?'暂停':'播放针迹'}</button>
        <button onClick={()=>useProjectStore.getState().updateProject(p=>({...p,silkView:{material:materialParams,lighting:lightingConfig,preset:selectedPreset,view:viewMode,camera:sceneRef.current?.cameraState(),display:{cloth,frame,quality,weave}}}),'保存仿真设置')}>保存仿真设置</button>
        <h4 style={{ margin: '16px 0 8px', fontSize: '13px', color: '#333' }}>导出</h4>
        <select
          value={exportSize}
          onChange={(e) => setExportSize(parseInt(e.target.value))}
          style={{ width: '100%', marginBottom: '8px', fontSize: '12px' }}
        >
          <option value={1024}>1024px 快速预览</option>
          <option value={2048}>2048px 展示</option>
          <option value={4096}>4096px 高清</option>
        </select>
        <button
          onClick={handleExport}
          style={{
            width: '100%', padding: '8px', fontSize: '12px',
            background: '#3a7d5c', color: '#fff', border: 'none',
            borderRadius: '4px', cursor: 'pointer',
          }}
        >
          导出PNG
        </button>

        <div style={{ marginTop: '16px', padding: '8px', background: '#f0ede5', borderRadius: '4px' }}>
          <div style={{ fontSize: '10px', color: '#888', lineHeight: '1.5' }}>
            数字参考模型，非实物测量。<br />
            材质参数为视觉预设。
          </div>
        </div>
      </div>
    </div>
  )
}
