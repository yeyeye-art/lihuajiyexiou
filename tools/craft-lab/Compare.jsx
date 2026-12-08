import React,{useState} from 'react'
import {calculateColorDeltaE} from './color-difference.ts'
export default function Compare({regions,lab,change}){
 const [photo,setPhoto]=useState(''),[sample,setSample]=useState(''),[region,setRegion]=useState(''),[error,setError]=useState('')
 const selected=regions.find(r=>r.id===region)||regions[0]
 async function load(file){
  if(!file)return
  try{
   if(file.size>12*1024*1024)throw Error('照片须小于 12 MB')
   const bitmap=await createImageBitmap(file)
   const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height))
   const c=document.createElement('canvas');c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close()
   setPhoto(c.toDataURL('image/jpeg',.9));setSample('');setError('')
  }catch(e){setError(e.message)}
 }
 function pick(e){const img=e.currentTarget,rect=img.getBoundingClientRect(),c=document.createElement('canvas');c.width=c.height=1;const ctx=c.getContext('2d');ctx.drawImage(img,Math.floor((e.clientX-rect.left)*img.naturalWidth/rect.width),Math.floor((e.clientY-rect.top)*img.naturalHeight/rect.height),1,1,0,0,1,1);setSample('#'+Array.from(ctx.getImageData(0,0,1,1).data.slice(0,3),n=>n.toString(16).padStart(2,'0')).join(''))}
 return <section><h3>实物照片与区域色差</h3><label>试绣照片 <input type="file" accept="image/*" onChange={e=>load(e.target.files[0])}/></label>{photo&&<img src={photo} alt="点击试绣照片取色" style={{display:'block',maxWidth:'100%',maxHeight:380}} onClick={pick}/>}<label>设计区域 <select value={selected?.id||''} onChange={e=>setRegion(e.target.value)}>{regions.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
 {sample&&selected&&<form onSubmit={e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));change(prev=>({...prev,observations:[...(prev.observations||[]),{...data,photo,sample,region:selected.id,target:selected.color,delta:calculateColorDeltaE(selected.color,sample),date:new Date().toISOString()}]}));setPhoto('');setSample('')}}><p>样本 {sample} · 设计 {selected.color} · ΔE76 {calculateColorDeltaE(selected.color,sample)}。光照和相机白平衡会影响读数。</p><label>关联试绣 <select name="trial" required>{lab.trials.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><label>实测线距、光源与调整建议 <textarea name="note" required/></label><button disabled={!lab.trials.length}>保存照片与校准记录</button></form>}
 {error&&<p role="alert">{error}</p>}{(lab.observations||[]).map((o,i)=><details key={i}><summary>{o.date} · ΔE76 {o.delta}</summary><p>{o.note}</p><img src={o.photo} width="240" alt="留档试绣照片"/></details>)}</section>
}
