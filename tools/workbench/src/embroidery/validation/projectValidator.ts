/**
 * 工程验证 —— 导入前安全检查
 */
import { EmbroideryProject, ValidationReport, ValidationIssue } from '../types'

export function validateProject(project: EmbroideryProject): ValidationReport {
  const issues: ValidationIssue[] = []

  // 检查空图层
  project.layers.forEach(layer => {
    if (layer.objects.length === 0) {
      issues.push({
        level: 'warning',
        code: 'EMPTY_LAYER',
        message: `图层"${layer.name}"没有任何对象`,
        layerId: layer.id
      })
    }
  })

  // 检查未引用的丝线
  const usedThreadIds = new Set<string>()
  project.layers.forEach(l => l.objects.forEach(o => usedThreadIds.add(o.stitch.threadId)))
  project.threads.forEach(t => {
    if (!usedThreadIds.has(t.id)) {
      issues.push({
        level: 'warning',
        code: 'UNUSED_THREAD',
        message: `丝线"${t.name}"未被任何对象引用`
      })
    }
  })

  // 检查对象缺少针迹设置
  project.layers.forEach(l => {
    l.objects.forEach(o => {
      if (!o.stitch.threadId) {
        issues.push({
          level: 'error',
          code: 'NO_THREAD',
          message: `对象"${o.name}"未指定丝线`,
          objectId: o.id,
          layerId: l.id
        })
      }
      if (o.stitch.density <= 0) {
        issues.push({
          level: 'error',
          code: 'INVALID_DENSITY',
          message: `对象"${o.name}"针距无效`,
          objectId: o.id,
          layerId: l.id
        })
      }
    })
  })

  // 检查画布尺寸
  if (project.settings.canvasWidth <= 0 || project.settings.canvasHeight <= 0) {
    issues.push({
      level: 'error',
      code: 'INVALID_CANVAS',
      message: '画布尺寸无效'
    })
  }

  return {
    issues,
    summary: {
      errors: issues.filter(i => i.level === 'error').length,
      warnings: issues.filter(i => i.level === 'warning').length
    }
  }
}
