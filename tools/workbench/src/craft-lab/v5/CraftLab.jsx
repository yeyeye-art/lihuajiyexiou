import Review from './Review.jsx'
import {stitchPreview,materialCsv,imageBytes} from './assets.js'
import Compare from './Compare.jsx'
import React, {useState} from 'react'
import {drawing,report,planHash,json,pack,unpack,vector} from './output.js'

const empty={materials:[],trials:[],reviews:[]}
const maps={outline:'轮廓',number:'区域编号',direction:'走针方向',color:'配色'}
function save(bytes,name,type){
 const url=URL.createObjectURL(new Blob([bytes],{type}))
 const a=document.createElement('a');a.href=url;a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}
export default function CraftLab({project,regions,change,restore}){
 const lab=project.craftLab||empty
 const [cfg,setCfg]=useState({paperSize:'A4',marginMm:10,overlapMm:10,scale:1,customWidthMm:210,customHeightMm:297})
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 async function run(fn){setBusy(true);try{await fn();setMessage('已完成')}catch(e){setMessage(e.message)}finally{setBusy(false)}}
 async function output(mode){
  if(!regions.length)throw Error('请先在当前工程生成区域针迹')
  const digest=await planHash(project,regions)
  if(mode in maps)return save(drawing(project,regions,cfg,mode),project.name+'-'+maps[mode]+'.pdf','application/pdf')
  const pdf=report(project,regions,lab,digest)
  if(mode==='report')return save(pdf,project.name+'-工艺说明书.pdf','application/pdf')
  const files={'project.lhdesign':json({format:'lihuaji-embroidery',formatVersion:'1.0.0',project}),'plan.json':json({digest,regions}),'report.pdf':pdf,'outline.svg':new TextEncoder().encode(vector(project,regions))}
  files["stitch-preview.png"]=await stitchPreview(project,regions)
  files["materials.csv"]=materialCsv(lab.materials)
  files["trials.json"]=json(lab.trials)
  for(const [i,o] of (lab.observations||[]).entries())if(o.photo?.startsWith("data:image/jpeg;base64,"))files["photos/sample-"+(i+1)+".jpg"]=await imageBytes(o.photo)
  for(const k of Object.keys(maps))files[k+'.pdf']=drawing(project,regions,cfg,k)
  save(await pack(files),project.name+'-作品包.zip','application/zip')
 }
 async function record(form){
  const data=Object.fromEntries(new FormData(form))
  const kind=data.kind;delete data.kind
  if(!data.name.trim())throw Error('请输入名称')
  if(kind==='trials'&&!regions.length)throw Error('生成针迹后才能建立试绣任务')
  const entry={...data,id:crypto.randomUUID(),createdAt:new Date().toISOString(),projectId:project.id,planHash:await planHash(project,regions)}
  if(kind==='trials')entry.status='待试绣'
  change(prev=>({...prev,[kind]:[...(prev[kind]||[]),entry]}));form.reset()
 }
 return <section style={{padding:20,overflow:'auto',height:'100%',boxSizing:'border-box'}}><h2>工艺实验室 · {project.name}</h2><p>{project.fabric.width} × {project.fabric.height} mm　{regions.length} 个已生成针迹的可见区域</p>
 <fieldset disabled={busy}><legend>原尺寸打印</legend><label>纸型 <select value={cfg.paperSize} onChange={e=>setCfg({...cfg,paperSize:e.target.value})}>{['A4','A3','custom'].map(x=><option key={x} value={x}>{x==='custom'?'自定义':x}</option>)}</select></label>
 {Object.entries({marginMm:'边距',overlapMm:'重叠',...(cfg.paperSize==='custom'?{customWidthMm:'纸宽',customHeightMm:'纸高'}:{})}).map(([k,v])=><label key={k}>{v} mm <input style={{width:65}} type="number" value={cfg[k]} onChange={e=>setCfg({...cfg,[k]:Number(e.target.value)})}/></label>)}<p>打印时选择实际大小，用尺核对图纸上的 100 mm 标线。</p>
 {Object.entries({...maps,report:'工艺说明书',bundle:'导出作品包'}).map(([k,v])=><button key={k} disabled={!regions.length} onClick={()=>run(()=>output(k))}>{v}</button>)}
 <label>恢复作品包 <input type="file" accept=".zip" onChange={e=>{const f=e.target.files[0];e.target.value='';if(f)run(async()=>{if(f.size>67108864)throw Error('作品包超过 64 MB');await restore(await unpack(new Uint8Array(await f.arrayBuffer())))})}}/></label></fieldset>
 {Object.entries({materials:'材料',trials:'试绣任务',reviews:'复核记录'}).map(([kind,title])=><section key={kind}><h3>{title}</h3><form onSubmit={e=>{e.preventDefault();const form=e.currentTarget;run(()=>record(form))}}><input type="hidden" name="kind" value={kind}/><label>名称 <input required name="name"/></label><label>记录人 <input required name="author"/></label><label>区域 <select name="region"><option>全图</option>{regions.map(r=><option key={r.id}>{r.name}</option>)}</select></label><label>{kind==='materials'?'色号、批次、底布与用量':'工艺参数、观察与依据'} <textarea name="note" required/></label><button disabled={busy}>添加{title}</button></form><ul>{lab[kind].map(r=><li key={r.id}>{r.name} · {r.author} · {r.region} · {r.status} {r.note}</li>)}</ul></section>)}
 <Review lab={lab} change={change}/><Compare regions={regions} lab={lab} change={change}/><p role="status">{message}</p></section>
}



