/**
 * Zustand 全局状态管理 —— 含撤销重做栈
 */
import { create } from 'zustand'
import { EmbroideryProject, HistoryState, Layer, DesignObject } from '../embroidery/types'
import { nanoid } from 'nanoid'

interface ProjectState {
  project: EmbroideryProject | null
  past: HistoryState[]         // 撤销栈
  future: HistoryState[]      // 重做栈
  selectedObjectIds: string[]
  selectedLayerId: string | null
  isDirty: boolean            // 是否有未保存更改

  // 操作
  setProject: (p: EmbroideryProject | null) => void
  updateProject: (updater: (p: EmbroideryProject) => EmbroideryProject, label?: string) => void
  undo: () => void
  redo: () => void
  canUndo: () => boolean
  canRedo: () => boolean

  // 图层
  addLayer: () => void
  deleteLayer: (id: string) => void
  updateLayer: (id: string, patch: Partial<Layer>) => void
  moveLayer: (id: string, direction: 'up' | 'down') => void

  // 选中
  selectObjects: (ids: string[]) => void
  selectLayer: (id: string | null) => void
}

const MAX_HISTORY = 50

function snapshot(p: EmbroideryProject, label: string): HistoryState {
  return {
    project: JSON.parse(JSON.stringify(p)),
    timestamp: Date.now(),
    label
  }
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  project: null,
  past: [],
  future: [],
  selectedObjectIds: [],
  selectedLayerId: null,
  isDirty: false,

  setProject: (p) => set({ project: p, selectedObjectIds: [], past: [], future: [], isDirty: false }),

  updateProject: (updater, label = '修改') => {
    const { project, past } = get()
    if (!project) return
    const newPast = [...past, snapshot(project, label)].slice(-MAX_HISTORY)
    const updated = updater(project)
    set({
      project: updated,
      past: newPast,
      future: [],
      isDirty: true
    })
  },

  undo: () => {
    const { project, past, future } = get()
    if (!project || past.length === 0) return
    const previous = past[past.length - 1]
    set({
      project: previous.project,
      past: past.slice(0, -1),
      future: [snapshot(project, '撤销'), ...future],
      isDirty: true
    })
  },

  redo: () => {
    const { project, past, future } = get()
    if (!project || future.length === 0) return
    const next = future[0]
    set({
      project: next.project,
      past: [...past, snapshot(project, '重做')],
      future: future.slice(1),
      isDirty: true
    })
  },

  canUndo: () => get().past.length > 0,
  canRedo: () => get().future.length > 0,

  addLayer: () => {
    const { project, updateProject } = get()
    if (!project) return
    updateProject((p) => {
      const newLayer: Layer = {
        id: nanoid(),
        name: `图层 ${p.layers.length + 1}`,
        visible: true,
        locked: false,
        opacity: 1,
        order: p.layers.length,
        objects: [],
        createdAt: Date.now()
      }
      return { ...p, layers: [...p.layers, newLayer] }
    }, '新建图层')
  },

  deleteLayer: (id) => {
    const { updateProject } = get()
    updateProject((p) => ({
      ...p,
      layers: p.layers.filter(l => l.id !== id)
    }), '删除图层')
  },

  updateLayer: (id, patch) => {
    const { updateProject } = get()
    updateProject((p) => ({
      ...p,
      layers: p.layers.map(l => l.id === id ? { ...l, ...patch } : l)
    }), '修改图层')
  },

  moveLayer: (id, direction) => {
    const { updateProject } = get()
    updateProject((p) => {
      const layers = [...p.layers]
      const idx = layers.findIndex(l => l.id === id)
      if (idx < 0) return p
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1
      if (swapIdx < 0 || swapIdx >= layers.length) return p
      ;[layers[idx], layers[swapIdx]] = [layers[swapIdx], layers[idx]]
      return { ...p, layers }
    }, '移动图层')
  },

  selectObjects: (ids) => set({ selectedObjectIds: ids }),
  selectLayer: (id) => set({ selectedLayerId: id })
}))

