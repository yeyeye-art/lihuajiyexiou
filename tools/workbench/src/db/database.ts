/**
 * Dexie IndexedDB —— 工程自动保存与本地草稿
 */
import Dexie, { Table } from 'dexie'
import { EmbroideryProject } from '../embroidery/types'

class ProjectDB extends Dexie {
  projects!: Table<EmbroideryProject, string>

  constructor() {
    super('lihuaji_workbench')
    this.version(1).stores({
      projects: 'id, name, updatedAt'
    })
    this.version(2).stores({assets:'id,hash,kind,updated,*deps', originals:'hash', revisions:'[id+rev],id,hash', folders:'id'})
  }
}

export const db = new ProjectDB()

/** 自动保存（防抖由调用方控制） */
export async function autoSave(project: EmbroideryProject): Promise<void> {
  try {
    await db.projects.put(project)
    console.log('[自动保存] 已保存到 IndexedDB:', project.name, new Date().toLocaleTimeString())
  } catch (e) {
    throw e
  }
}

/** 加载最近草稿 */
export async function loadLatest(): Promise<EmbroideryProject | null> {
  const all = await db.projects.orderBy('updatedAt').reverse().limit(1).toArray()
  return all[0] ?? null
}

/** 获取所有工程列表 */
export async function listProjects(): Promise<EmbroideryProject[]> {
  return db.projects.orderBy('updatedAt').reverse().toArray()
}

/** 删除工程 */
export async function deleteProject(id: string): Promise<void> {
  await db.projects.delete(id)
}
