import {clipSegmentToRegion} from '../embroidery/geometry/clipping'
import {diagnoseStitches} from '../embroidery/diagnostics/boundary-check'

export const rules=Object.freeze({
 '6.0.1':{repair:'regenerate-region',direction:'straight-axis',palette:'selected-region'},
 '6.1.0':{repair:'clip-affected',direction:'section-centerline',palette:'brightness-order'}
})
export const RULE_VERSION='6.1.0'
export function luminance(hex){
 const channels=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
 return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722
}
export function palettes(objects){
 const families={青绿:['#3F5A4F','#7B9480','#C8D6C9','#EDE9DF'],梨白:['#475349','#A8AC99','#E1DED3','#F8F6EF'],朱砂:['#583A36','#A04F42','#DE9D86','#F2E7DC']}
 const sorted=[...objects].sort((a,b)=>luminance(a.fillColor)-luminance(b.fillColor))
 const levels=[...new Set(sorted.map(o=>luminance(o.fillColor)))]
 return Object.entries(families).map(([name,colors])=>{
  const mapping=sorted.map(o=>({id:o.id,name:o.name,from:o.fillColor,to:colors[Math.round(levels.indexOf(luminance(o.fillColor))*3/Math.max(1,levels.length-1))]}))
  const targets=new Map(mapping.map(item=>[item.id,item.to]))
  const bySource=new Map(sorted.map(o=>[JSON.stringify([o.trace.sourceId,o.trace.regionId]),o]))
  let adjacent=0,lowContrast=0
  for(const o of sorted)for(const n of o.trace.neighbors||[]){
   const q=bySource.get(JSON.stringify([o.trace.sourceId,n]))
   if(!q||q.id<=o.id)continue
   adjacent++
   if(Math.abs(luminance(targets.get(o.id))-luminance(targets.get(q.id)))<.08)lowContrast++
  }
  return {name,mapping,label:name+' · '+mapping.length+' 个区域 · '+adjacent+' 对相邻区域中 '+lowContrast+' 对亮度接近'}
 })
}

export function repair(region,outer,holes){
 const original=diagnoseStitches(region.stitchSegments,region.id,outer,holes)
 const faulty=new Set(original.issues.map(i=>i.stitchId))
 const ids=new Set(region.stitchSegments.map(s=>s.id))
 const segments=region.stitchSegments.flatMap(s=>{
  if(!faulty.has(s.id))return [s]
  return clipSegmentToRegion(s.startMm,s.endMm,outer,holes).flatMap(({start,end})=>{
   const dx=end.x-start.x,dy=end.y-start.y,length=Math.hypot(dx,dy)
   if(!(length>1e-7))return []
   const count=Math.ceil(length/15)
   return Array.from({length:count},(_,i)=>{
    let id=s.id+'-repair-'+i
    while(ids.has(id))id+='r'
    ids.add(id)
    return {...s,id,startMm:{x:start.x+dx*i/count,y:start.y+dy*i/count},endMm:{x:start.x+dx*(i+1)/count,y:start.y+dy*(i+1)/count},lengthMm:length/count}
   })
  })
 })
 const updated={...region,stitchSegments:segments.map((s,i)=>s.order===i?s:{...s,order:i})}
 return {region:updated,remaining:diagnoseStitches(segments,region.id,outer,holes).issues.length,count:faulty.size}
}

