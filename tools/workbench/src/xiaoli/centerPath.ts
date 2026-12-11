import {clipSegmentToRegion} from '../embroidery/geometry/clipping'
import type {Point} from '../embroidery/geometry/containment'
export function frame(angle:number){
 const r=angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r)
 return {u:(p:Point)=>p.x*c+p.y*s,v:(p:Point)=>-p.x*s+p.y*c,point:(u:number,v:number)=>({x:c*u-s*v,y:s*u+c*v})}
}
export function centerPath(outer:Point[],holes:Point[][],angle:number){
 const f=frame(angle),us=outer.map(f.u),vs=outer.map(f.v)
 const lo=Math.min(...us),hi=Math.max(...us),bottom=Math.min(...vs)-1,top=Math.max(...vs)+1
 const path:Point[]=[]
 for(const t of [.08,.29,.5,.71,.92]){
  const u=lo+(hi-lo)*t
  const spans=clipSegmentToRegion(f.point(u,bottom),f.point(u,top),outer,holes)
  const wide=spans.sort((a,b)=>Math.abs(f.v(b.end)-f.v(b.start))-Math.abs(f.v(a.end)-f.v(a.start)))[0]
  if(wide)path.push(f.point(u,(f.v(wide.start)+f.v(wide.end))/2))
 }
 return path
}
