import {jsPDF} from 'jspdf'
import {calculatePageLayout,PAPER_SIZES} from './print-layout.ts'
import {zipSync,strToU8,strFromU8,unzipSync} from 'fflate'

export const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')
export const planHash=(p,regions)=>hash(strToU8(JSON.stringify([p.id,p.fabric.width,p.fabric.height,regions])))
export const json=value=>strToU8(JSON.stringify(value,null,2))
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]))
function loops(r){return [r.outerPathMm,...r.holesMm].map(path=>{
  if(typeof path!=='string'||!/^M(?:[\d.eE+,\sLM-])+Z$/.test(path))throw Error('区域轮廓不是工作台生成的闭合毫米路径')
  const pts=Array.from(path.matchAll(/[ML](-?[\d.eE+-]+)\s+(-?[\d.eE+-]+)/g),m=>[Number(m[1]),Number(m[2])])
  if(pts.length<3||pts.some(p=>!p.every(Number.isFinite)))throw Error('无效轮廓')
  return pts
})}
export function vector(p,regions){
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+p.fabric.width+'mm" height="'+p.fabric.height+'mm" viewBox="0 0 '+p.fabric.width+' '+p.fabric.height+'">'+regions.map(r=>'<path fill-rule="evenodd" fill="'+esc(r.color)+'" stroke="#333" stroke-width=".2" d="'+esc([r.outerPathMm,...r.holesMm].join(' '))+'"/>').join('')+'</svg>'
}
export function drawing(p,regions,cfg,mode){
 const paper=cfg.paperSize==='custom'?{width:cfg.customWidthMm,height:cfg.customHeightMm}:PAPER_SIZES[cfg.paperSize]
 const layout=calculatePageLayout(p.fabric.width,p.fabric.height,cfg)
 if(layout.error||!paper||paper.width<115||cfg.marginMm<7||layout.totalPages>250)throw Error(layout.error||'纸宽至少 115 mm，边距至少 7 mm，最多 250 页')
 const options={unit:'mm',format:[paper.width,paper.height],orientation:paper.width>paper.height?'landscape':'portrait',compress:true}
 const pdf=new jsPDF(options),m=cfg.marginMm
 const geometry=regions.map(loops)
 for(const [i,t] of layout.pages.entries()){
   if(i)pdf.addPage(options.format,options.orientation)
   pdf.saveGraphicsState();pdf.rect(m,m,t.widthMm,t.heightMm,null);pdf.clip();pdf.discardPath()
   for(const [k,r] of regions.entries()){
     pdf.setDrawColor(60);pdf.setLineWidth(.18)
     for(const ring of geometry[k]){
       ring.forEach(([x,y],j)=>pdf[j?'lineTo':'moveTo'](x+m-t.offsetXMm,y+m-t.offsetYMm));pdf.close()
     }
     if(mode==='color'){pdf.setFillColor(r.color);pdf.fillStrokeEvenOdd()}else pdf.stroke()
     const stitches=r.stitchSegments
     if(mode==='direction'){pdf.setDrawColor(r.color);for(const s of stitches)if(s.kind==='surface')pdf.line(m+s.startMm.x-t.offsetXMm,m+s.startMm.y-t.offsetYMm,m+s.endMm.x-t.offsetXMm,m+s.endMm.y-t.offsetYMm)}
     if(mode==='number'&&stitches.length){const s=stitches[Math.floor(stitches.length/2)];pdf.setFontSize(9);pdf.text(String(k+1),m+(s.startMm.x+s.endMm.x)/2-t.offsetXMm,m+(s.startMm.y+s.endMm.y)/2-t.offsetYMm)}
   }
   pdf.restoreGraphicsState();pdf.setDrawColor(65);pdf.setLineWidth(.15)
   for(const x of [m,m+t.widthMm])for(const y of [m,m+t.heightMm]){pdf.line(x-2,y,x+2,y);pdf.line(x,y-2,x,y+2)}
   const y=paper.height-3;pdf.line(5,y,105,y);pdf.line(5,y-1,5,y+1);pdf.line(105,y-1,105,y+1);pdf.setFontSize(7);pdf.text('100 mm | 1:1',6,y-1)
   pdf.text((t.pageX+1)+' / '+(t.pageY+1)+'   '+(i+1)+' of '+layout.totalPages,paper.width-5,y,{align:'right'})
 }
 return new Uint8Array(pdf.output('arraybuffer'))
}
// Chinese labels use the browser's locally available Chinese font. Only labels
// are rasterized; the physical drawing is emitted as PDF path operators.
export function report(p,regions,lab,digest){
 const pdf=new jsPDF({compress:true}), c=document.createElement('canvas');c.width=1300;c.height=70
 const ctx=c.getContext('2d');let y=18
 function line(text,title=false){
   ctx.font=(title?'bold 40':'30')+'px "Microsoft YaHei",sans-serif'
   let row=''
   function flush(){if(y>278){pdf.addPage();y=18}ctx.clearRect(0,0,c.width,c.height);ctx.fillStyle='#34463b';ctx.fillText(row,0,48);pdf.addImage(c.toDataURL(),'PNG',15,y,180,9.69);y+=title?12:9;row=''}
   for(const ch of String(text)){if(ctx.measureText(row+ch).width>1280)flush();row+=ch}flush()
 }
 line(p.name,true);line('数字苏绣工艺说明书');line('工程 '+p.id+'   格式 '+p.version);line('布面 '+p.fabric.width+' × '+p.fabric.height+' mm');line('针迹计划 SHA-256');line(digest)
 line('区域与制作顺序',true)
 regions.forEach((r,i)=>{line((i+1)+'　'+r.name+'　'+r.color+'　'+r.stitchType);line('方向 '+r.directionDeg+'°　针距 '+r.spacingMm+' mm　针长 '+r.stitchLengthMm+' mm　'+r.stitchSegments.length+' 针');line('批次 '+[...new Set(r.stitchSegments.map(s=>s.batchId))].join('、'))})
 line('材料与来源',true);if(!lab.materials.length)line('厂商色号、底布、股数与实际用量待制作人确认。')
 lab.materials.forEach(m=>line(Object.values(m).filter(v=>typeof v==='string'&&!v.startsWith('data:')).join('　')))
 line('试绣与复核',true);line('任务 '+lab.trials.length+' 项。数字线长不含留线、换线与损耗。')
 for(const t of lab.trials){line(t.name+'　'+t.status);line(t.note||'等待记录')}
 for(const r of lab.reviews)line([r.author,r.region,r.note].join('　'))
 line(lab.source||'素材来源及授权待确认。');return new Uint8Array(pdf.output('arraybuffer'))
}
export async function pack(files){
 const entries=[];for(const [name,b] of Object.entries(files))entries.push({name,size:b.length,sha256:await hash(b)})
 const bytes=zipSync({...files,'manifest.json':json({format:'lihuaji-craft',version:1,entries})},{level:0})
 if(bytes.length>64*1024*1024)throw Error('作品包超过 64 MB，请缩小照片');return bytes
}
export async function unpack(bytes){
 if(bytes.length>64*1024*1024)throw Error('文件超过 64 MB')
 let total=0,count=0;const seen=new Set()
 const files=unzipSync(bytes,{filter:f=>{
   if(++count>256||seen.has(f.name)||!/^([a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(f.name)||f.compression!==0||f.originalSize!==f.size||(total+=f.size)>64*1024*1024)throw Error('不支持的作品包条目')
   seen.add(f.name);return true
 }})
 const m=JSON.parse(strFromU8(files['manifest.json']));if(m.format!=='lihuaji-craft'||m.version!==1||!Array.isArray(m.entries)||m.entries.length!==count-1)throw Error('清单版本或文件数量不符')
 const checked=new Set(['manifest.json'])
 for(const e of m.entries){const b=files[e.name];if(checked.has(e.name)||!b||b.length!==e.size||await hash(b)!==e.sha256)throw Error('文件校验失败');checked.add(e.name)}
 return new File([files['project.lhdesign']],'project.lhdesign',{type:'application/json'})
}
