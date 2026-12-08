export async function imageBytes(url){
 const response=await fetch(url);return new Uint8Array(await response.arrayBuffer())
}
export function stitchPreview(project,regions){
 const canvas=document.createElement('canvas'),{width,height}=project.fabric
 const scale=2048/Math.max(width,height)
 canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale))
 const ctx=canvas.getContext('2d');ctx.scale(scale,scale);ctx.fillStyle=project.fabric.color||'#faf7ef';ctx.fillRect(0,0,width,height);ctx.lineCap='round'
 for(const region of regions){
  ctx.strokeStyle=region.color;ctx.lineWidth=.25;ctx.fillStyle=region.color
  ctx.beginPath()
  for(const s of region.stitchSegments)if(s.kind==='surface'){ctx.moveTo(s.startMm.x,s.startMm.y);ctx.lineTo(s.endMm.x,s.endMm.y)}
  ctx.stroke()
  for(const k of region.knots){ctx.beginPath();ctx.arc(k.positionMm.x,k.positionMm.y,k.knotSizeMm/2,0,Math.PI*2);ctx.fill()}
 }
 return imageBytes(canvas.toDataURL('image/png'))
}
export function materialCsv(records){
 function cell(s){let value=String(s??'');if(/^[\s]*[=+@-]/.test(value))value="'"+value;return '"'+value.replaceAll('"','""')+'"'}
 const rows=[['材料','区域','记录人','规格与用量'],...records.map(m=>[m.name,m.region,m.author,m.note])]
 return new TextEncoder().encode('\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n'))
}
