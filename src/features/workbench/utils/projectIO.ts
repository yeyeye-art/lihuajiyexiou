/**
 * 工程文件导入导出 —— .lhdesign 格式（JSON）
 */
import { EmbroideryProject } from '../embroidery/types';

import { validProject } from './validate';

const FILE_EXT = '.lhdesign';
const FILE_MIME = 'application/json';
const FORMAT_VERSION = '1.0.0';

/** 导出工程为 .lhdesign 文件 */
export function exportProject(project: EmbroideryProject): void {
  const data = {
    format: 'lihuaji-embroidery',
    formatVersion: FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    project,
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: FILE_MIME });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${project.name}${FILE_EXT}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** 导入 .lhdesign 文件 */
export async function importProject(file: File): Promise<EmbroideryProject> {
  const text = await file.text();
  const data = JSON.parse(text);

  // 校验格式
  if (data.format !== 'lihuaji-embroidery') {
    throw new Error('文件格式不正确：不是梨花季工程文件');
  }
  if (data.formatVersion !== FORMAT_VERSION || !validProject(data.project)) {
    throw new Error('工程版本或图层、素材、对象数据不受支持');
  }

  console.log('[导入] 成功加载工程:', data.project.name);
  return data.project as EmbroideryProject;
}

/** 创建空白工程 */
export function createBlankProject(name: string): EmbroideryProject {
  return {
    id: crypto.randomUUID(),
    version: FORMAT_VERSION,
    name,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    fabric: {
      id: 'default',
      name: '素绉缎',
      width: 240,
      height: 240,
      weave: 'silk',
      threadCount: 40,
      color: '#faf8f3',
    },
    threads: [],
    layers: [
      {
        id: crypto.randomUUID(),
        name: '背景层',
        visible: true,
        locked: false,
        opacity: 1,
        order: 0,
        objects: [],
        createdAt: Date.now(),
      },
    ],
    settings: {
      canvasWidth: 800,
      canvasHeight: 800,
      gridSize: 20,
      snapToGrid: false,
      units: 'mm',
    },
  };
}
