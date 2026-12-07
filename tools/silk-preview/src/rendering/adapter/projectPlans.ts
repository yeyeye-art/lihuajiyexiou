import type {EmbroideryProject,DesignObject} from '../../../../../src/features/workbench/embroidery/types'
import type {EmbroideryRegionV2} from '../../embroidery/stitch-types'

export type PlannedProject=EmbroideryProject & {stitchPlans?:Record<string,{signature:string;region:EmbroideryRegionV2}>}
export function signature(p:EmbroideryProject,o:DesignObject){
  return JSON.stringify([o.pathData,o.transform,o.pivot,p.fabric.width,p.fabric.height,p.settings.canvasWidth,p.settings.canvasHeight])
}
export function visiblePlans(p:PlannedProject|null){
  if(!p)return []
  return p.layers.filter(l=>l.visible).flatMap(l=>l.objects.flatMap(o=>{
    const plan=p.stitchPlans?.[o.id]
    if(!plan || plan.signature!==signature(p,o) || !Array.isArray(plan.region?.stitchSegments) || !Array.isArray(plan.region?.knots))return []
    const point=(q:{x:number;y:number}|undefined)=>q && Number.isFinite(q.x)&&Number.isFinite(q.y)
    if(plan.region.stitchSegments.some(s=>!s||s.regionId!==o.id||!point(s.startMm)||!point(s.endMm)) ||
      plan.region.knots.some(k=>!k||k.regionId!==o.id||!point(k.positionMm)||!Number.isFinite(k.knotSizeMm)||k.knotSizeMm<=0))return []
    return [{...plan.region,color:o.fillColor,name:o.name}]
  }))
}
