import {frame,centerPath} from './centerPath';
import type {Point} from '../embroidery/geometry/containment';
import { buildPlan } from "../workbench/stitch-design/plan";
import { regionMillimeters } from "../pro-editor/tracing/regionMillimeters";
import { diagnoseStitches } from "../embroidery/diagnostics/boundary-check";
import type {
  EmbroideryProject,
  DesignObject,
} from "../pro-editor/embroidery/types";
/** Split scanlines at the central axis. Both halves retain V3's hole clipping. */
export function leafPlan(
  p: EmbroideryProject,
  o: DesignObject,
  axis: number,
  spread: number,
  spacing: number,
  length: number, guide?:Point[],
) {
  const { outer, holes } = regionMillimeters(p, o);
  const f=frame(axis)
  const points=(guide?.length?guide:centerPath(outer,holes,axis)).slice().sort((a,b)=>f.u(a)-f.u(b))
  const axisPoints=points.filter((p,i)=>!i||f.u(p)-f.u(points[i-1])>1e-6)
  if(axisPoints.length<2)throw Error('需要至少两个沿主轴分开的引导点')
  const sides=axisPoints.slice(1).flatMap((q,i)=>{
    const p0=axisPoints[i],du=f.u(q)-f.u(p0),dv=f.v(q)-f.v(p0)
    const left=i===0?-Infinity:f.u(p0),right=i===axisPoints.length-2?Infinity:f.u(q)
    return [-1,1].map(side=>{
      const direction=(axis+Math.atan2(dv,du)*180/Math.PI+side*spread+360)%180
      const {region}=buildPlan(p,o,'straight',direction,spacing,length,1)
      const segments=region.stitchSegments.flatMap(s=>{
        const a=s.startMm,b=s.endMm
        let lo=0,hi=1
        const signed=(v:Point)=>side*(f.v(v)-f.v(p0)-(f.u(v)-f.u(p0))*dv/du)
        for(const [x,y] of [[f.u(a)-left,f.u(b)-left],[right-f.u(a),right-f.u(b)],[signed(a),signed(b)]]){
          if(x<0&&y<0)return []
          if((x<0)!==(y<0)){const t=x/(x-y);if(x<0)lo=Math.max(lo,t);else hi=Math.min(hi,t)}
        }
        if(hi-lo<1e-8)return []
        const at=(t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})
        const startMm=at(lo),endMm=at(hi),lengthMm=Math.hypot(endMm.x-startMm.x,endMm.y-startMm.y)
        return lengthMm>1e-7?[{...s,startMm,endMm,lengthMm}]:[]
      })
      return {region,segments}
    })
  })
  const stitchSegments=sides.flatMap(s=>s.segments).map((s,i)=>({...s,id:o.id+'-'+i,order:i}))
  const region = {
    ...sides[0].region,
    stitchSegments,
    directionDeg: axis,
    algorithmVersion: "6.1-leaf",
    directionModel: { type: "leaf", axis, spread, points:axisPoints },
  };
  return {
    region,
    diagnosis: diagnoseStitches(stitchSegments, o.id, outer, holes),
  };
}

