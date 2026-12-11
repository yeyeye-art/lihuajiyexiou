import Library from './library/Library'
import Product from './product/Product'
import Assistant from './xiaoli/Assistant'
/**
 * 梨花季·专业译绣工坊 —— 主应用
 * 第一阶段: 工程数据结构 + 三栏式工作台 + 图层 + 撤销重做 + 自动保存
 */
import { useEffect, useCallback } from 'react'
import { useProjectStore } from './store/projectStore'
import { createBlankProject, exportProject, importProject } from './pro-editor/utils/projectIO'
import { createLihuaDemo } from './pro-editor/utils/demoProject'
import { autoSave, loadLatest } from './db/database'
import Editor from './pro-editor/Editor'



import StitchWorkspace from './workbench/stitch-design/StitchWorkspace'
import {visiblePlans} from './rendering/adapter/projectPlans'
import { SimulationWorkspace } from './workbench/simulation/SimulationWorkspace'
import CraftLabWorkspace from './craft-lab/v5/CraftLab'
import { EmbroideryRegionV2 } from './embroidery/stitch-types'
import { useState } from 'react'

type WorkMode = 'workbench' | 'tracing' | 'stitch' | 'simulation' | 'craft-lab' | 'creative' | 'assets'

export default function App() {
  const [mode, setMode] = useState<WorkMode>('workbench')
  const {
    project, setProject, updateProject,
    undo, redo, canUndo, canRedo,
    selectedObjectIds, isDirty
  } = useProjectStore()

  const [saveError,setSaveError]=useState('')
  const [canSave, setCanSave] = useState(true)
  useEffect(() => {
    let active = true
    loadLatest().then(draft => {
      if (!active) return
      setProject(draft || createLihuaDemo())
      if (!draft) useProjectStore.setState({isDirty: true})
    }).catch(() => {
      if (!active) return
      setCanSave(false)
      setSaveError('草稿读取失败，请导出工程')
      setProject(createLihuaDemo())
    })
    return () => { active = false }
  }, [setProject])
  // 自动保存（防抖 2 秒）
  useEffect(() => {
    if (!project || !isDirty || !canSave) return
    const timer = setTimeout(() => {
      autoSave({ ...project, updatedAt: Date.now() }).then(()=>{
        if(useProjectStore.getState().project===project){useProjectStore.setState({isDirty:false});setSaveError('')}
      }).catch(()=>{if(useProjectStore.getState().project===project)setSaveError('保存失败，请导出工程')})
    }, 2000)
    return () => clearTimeout(timer)
  }, [project, isDirty, canSave])

  const handleNew = useCallback(() => {
    const name = prompt('工程名称:', '梨花绣稿')
    if (!name) return
    setProject(createBlankProject(name));useProjectStore.setState({isDirty:true})
  }, [])

  const handleExport = useCallback(() => {
    if (!project) return
    exportProject({ ...project, updatedAt: Date.now() })
  }, [project])

  const handleImport = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const p = await importProject(file)
      setProject(p);useProjectStore.setState({isDirty:true})
    } catch (err) {
      alert('导入失败: ' + (err as Error).message)
    }
    e.target.value = ''
  }, [])

  return (
    <div className="app-layout">
      {/* 顶部工具栏 */}
      <div className="toolbar">
        <strong style={{ marginRight: 16 }}>梨花季·译绣工坊</strong>
        <Assistant key={project?.id} navigate={setMode} mode={mode}/><button onClick={handleNew}>新建</button>
        <button onClick={handleExport} disabled={!project}>导出</button>
        <label style={{ cursor: 'pointer' }}>
          <span style={{
            padding: '6px 12px', border: '1px solid #d0cdc5',
            borderRadius: 4, fontSize: 13, background: '#faf9f6'
          }}>导入</span>
          <input type="file" accept=".lhdesign,application/json" style={{ display: 'none' }} onChange={handleImport} />
        </label>
        <div className="sep" />
        <button
          onClick={() => setMode('workbench')}
          style={{ fontWeight: mode === 'workbench' ? 600 : 400 }}
        >
          工作台
        </button>
        <button
          onClick={() => setMode('tracing')}
          style={{ fontWeight: mode === 'tracing' ? 600 : 400 }}
        >
          智能描摹
        </button>
        <button
          onClick={() => setMode('stitch')}
          style={{ fontWeight: mode === 'stitch' ? 600 : 400 }}
        >
          工艺设计
        </button>
        <button
          onClick={() => setMode('simulation')}
          style={{ fontWeight: mode === 'simulation' ? 600 : 400 }}
        >
          丝线仿真
        </button>
        <button
          onClick={() => setMode('craft-lab')}
          style={{ fontWeight: mode === 'craft-lab' ? 600 : 400 }}
        >
          工艺实验室
        </button>
        <button onClick={()=>setMode('creative')}>文创设计</button><button onClick={()=>setMode('assets')}>数字资产</button>
        <div className="sep" />
        <button onClick={undo} disabled={!canUndo()}>↩ 撤销</button>
        <button onClick={redo} disabled={!canRedo()}>↪ 重做</button>
        <div className="sep" />
        <span style={{ fontSize: 12, color: '#999' }}>
          {project?.name ?? '未打开工程'}
          {isDirty && ' ●'}
        </span>
      </div>

      {/* 主区域 */}
      {mode === 'workbench' && project && <div style={{flex:1, minHeight:0, overflow:'auto'}}><Editor key={project.id} project={project} change={next=>updateProject(()=>next)} /></div>}
      {mode === 'tracing' && (
        <div className="main-area" style={{ background: '#f9f8f5' }}>
          {project && <Editor startTrace key={project.id} project={project} change={next=>updateProject(()=>next)} />}
        </div>
      )}
      {mode === 'stitch' && (
        <div className="main-area" style={{ background: '#f9f8f5' }}>
          <StitchWorkspace />
        </div>
      )}
      {mode === 'simulation' && (
        <div className="main-area" style={{ background: '#f9f8f5', padding: 0 }}>
          <SimulationWorkspace regions={visiblePlans(project)} />
        </div>
      )}
      {mode === 'craft-lab' && (
        <div className="main-area" style={{ background: '#f9f8f5', padding: 0 }}>
          {project && <CraftLabWorkspace key={project.id} project={project} regions={visiblePlans(project)} change={fn=>updateProject(p=>({...p,craftLab:fn(("craftLab" in p ? p.craftLab : undefined) as Parameters<typeof fn>[0] ?? {materials:[],trials:[],reviews:[]})}),"更新工艺档案")} restore={async file=>{const next=await importProject(file);setProject(next);useProjectStore.setState({isDirty:true})}}/>}
        </div>
      )}
      {mode==='creative' && <Product/>}{mode==='assets' && <Library/>}
      {/* 状态栏 */}
      <div className="status-bar">
        <span>对象: {selectedObjectIds.length} 个选中</span>
        <span>图层: {project?.layers.length ?? 0}</span>
        <span>{!canSave ? saveError : isDirty ? saveError || '● 未保存' : '✓ 已保存'}</span>
      </div>
    </div>
  )
}
