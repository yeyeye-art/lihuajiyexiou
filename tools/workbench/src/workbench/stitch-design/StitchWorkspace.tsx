import {buildPlan} from './plan'
/**
 * V3.5: 工艺设计工作区
 * StitchWorkspace.tsx
 *
 * 集成：针法选择、参数调整、针迹生成、诊断、导出
 */
import { useState, useEffect } from 'react'
import {useProjectStore} from '../../store/projectStore'
import {signature,type PlannedProject} from '../../rendering/adapter/projectPlans'
import { StitchSegment } from '../../embroidery/stitch-types'
import { exportStitchesJSON, exportStitchesCSV, exportStitchesSVG, downloadFile } from '../../embroidery/export/stitch-export'

type StitchType = 'straight' | 'tao' | 'gun'

export default function StitchWorkspace() {
  const [stitchType, setStitchType] = useState<StitchType>('straight')
  const [angleDeg, setAngleDeg] = useState(45)
  const [spacingMm, setSpacingMm] = useState(1.5)
  const [stitchLengthMm, setStitchLengthMm] = useState(5)
  const [batches, setBatches] = useState(3)
  const [stitches, setStitches] = useState<StitchSegment[]>([])
  const [diagnostic, setDiagnostic] = useState<string>('')
  const [generating, setGenerating] = useState(false)

  const project=useProjectStore(s=>s.project) as import('../../pro-editor/embroidery/types').EmbroideryProject | null
  const objects=project?.layers.filter(l=>l.visible&&!l.locked).flatMap(l=>l.objects).filter(o=>'trace' in o && o.pathData) || []
  const selected=useProjectStore(s=>s.selectedObjectIds[0]);const select=(id:string)=>useProjectStore.getState().selectObjects([id])
  const object=objects.find(o=>o.id===selected)||objects[0]
  useEffect(()=>{setStitches([]);setDiagnostic('')},[object,stitchType,angleDeg,spacingMm,stitchLengthMm,batches])
  const preset=(object as typeof object & {assetStitchPreset?:{type:StitchType;direction:number;density:number}})?.assetStitchPreset
  useEffect(()=>{if(preset&&['straight','tao','gun'].includes(preset.type)&&Number.isFinite(preset.direction)&&preset.density>0&&preset.density<=20){setStitchType(preset.type);setAngleDeg(preset.direction);setSpacingMm(preset.density)}},[object?.id,preset])
  function generate(){
    if(!object || !project)return
    setGenerating(true)
    setDiagnostic('')

    try {
      const {region,diagnosis:diag}=buildPlan(project,object,stitchType,angleDeg,spacingMm,stitchLengthMm,batches)
      const result=region.stitchSegments;setStitches(result)
      useProjectStore.getState().updateProject(p=>({...p,stitchPlans:{...(p as PlannedProject).stitchPlans,[object.id]:{region,signature:signature(project,object)}}}),'保存区域针迹计划')

      // 运行诊断

      const errors = diag.issues.filter(i => i.severity === 'error').length
      const warnings = diag.issues.filter(i => i.severity === 'warning').length
      setDiagnostic(
        `生成 ${result.length} 针 | 总长 ${diag.stats.totalLengthMm}mm | ` +
        `错误 ${errors} | 警告 ${warnings} | 估算覆盖率 ${diag.stats.coveragePercent}%`
      )

    } catch(e){setStitches([]);setDiagnostic((e as Error).message)}
    finally{setGenerating(false)}
  }

  const handleExport = (format: 'json' | 'csv' | 'svg') => {
    if (!project || !object || stitches.length === 0) return
    if (format === 'json') {
      downloadFile('stitches.json', exportStitchesJSON(stitches, [], object.name), 'application/json')
    } else if (format === 'csv') {
      downloadFile('stitches.csv', exportStitchesCSV(stitches), 'text/csv')
    } else {
      downloadFile('stitches.svg', exportStitchesSVG(stitches, project.fabric.width, project.fabric.height), 'image/svg+xml')
    }
  }

  return (
    <div style={{ padding: 16, height: '100%', overflow: 'auto', background: '#f9f8f5' }}>
      <h2 style={{ marginBottom: 12, fontSize: 16 }}>工艺设计 · V3.0 针迹引擎</h2>

      {/* 针法选择 */}
      <label>工程区域<select value={object?.id||''} onChange={e=>select(e.target.value)}>{objects.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      {!object && <p>请先在智能描摹中将独立对象加入工程。</p>}
      <p>数字针法参考模型</p>
      <div style={{ marginBottom: 12 }}>
        <label style={{ fontSize: 13, color: '#666' }}>针法类型：</label>
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          {([
            ['straight', '齐针'],
            ['tao', '套针'],
            ['gun', '滚针']
          ] as [StitchType, string][]).map(([t, label]) => (
            <button key={t} onClick={() => setStitchType(t)}
              style={{
                padding: '6px 14px', cursor: 'pointer', fontSize: 13,
                border: stitchType === t ? '2px solid #6b9e6b' : '1px solid #ccc',
                background: stitchType === t ? '#eef4ed' : '#fff'
              }}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 参数面板 */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
        <div>
          <label style={{ fontSize: 12, color: '#666' }}>方向角度: {angleDeg}°</label>
          <input type="range" min={0} max={180} value={angleDeg}
            onChange={e => setAngleDeg(parseInt(e.target.value))} style={{ width: '100%' }} />
        </div>
        <div>
          <label style={{ fontSize: 12, color: '#666' }}>针距: {spacingMm}mm</label>
          <input type="range" min={0.5} max={5} step={0.1} value={spacingMm}
            onChange={e => setSpacingMm(parseFloat(e.target.value))} style={{ width: '100%' }} />
        </div>
        <div>
          <label style={{ fontSize: 12, color: '#666' }}>针长: {stitchLengthMm}mm</label>
          <input type="range" min={1} max={15} step={0.5} value={stitchLengthMm}
            onChange={e => setStitchLengthMm(parseFloat(e.target.value))} style={{ width: '100%' }} />
        </div>
        {stitchType === 'tao' && (
          <div>
            <label style={{ fontSize: 12, color: '#666' }}>批次数: {batches}</label>
            <input type="range" min={2} max={6} value={batches}
              onChange={e => setBatches(parseInt(e.target.value))} style={{ width: '100%' }} />
          </div>
        )}
      </div>

      {/* 生成按钮 */}
      <button onClick={generate} disabled={generating || !object}
        style={{
          padding: '8px 20px', background: '#6b9e6b', color: '#fff',
          border: 'none', borderRadius: 4, cursor: generating ? 'wait' : 'pointer'
        }}>
        {generating ? '生成中...' : '生成针迹'}
      </button>

      {/* 诊断结果 */}
      {diagnostic && (
        <div style={{ marginTop: 12, padding: 10, background: '#f0f7f0', borderRadius: 4, fontSize: 13 }}>
          {diagnostic}
        </div>
      )}

      {/* 导出按钮 */}
      {stitches.length > 0 && (
        <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
          <button onClick={() => handleExport('json')}
            style={{ padding: '6px 12px', fontSize: 12, cursor: 'pointer' }}>导出 JSON</button>
          <button onClick={() => handleExport('csv')}
            style={{ padding: '6px 12px', fontSize: 12, cursor: 'pointer' }}>导出 CSV</button>
          <button onClick={() => handleExport('svg')}
            style={{ padding: '6px 12px', fontSize: 12, cursor: 'pointer' }}>导出 SVG</button>
        </div>
      )}

      {/* 针迹预览 */}
      {stitches.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 12, color: '#888', marginBottom: 4 }}>针迹预览</div>
          <svg width="100%" height={320} viewBox={["0","0",project?.fabric.width,project?.fabric.height].join(" ")}><path fill="none" stroke={object?.fillColor} strokeWidth=".18" d={stitches.map(s=>"M"+s.startMm.x+" "+s.startMm.y+"L"+s.endMm.x+" "+s.endMm.y).join("")}/>
          </svg>
        </div>
      )}
    </div>
  )
}
