import React from 'react'
// Only a person in the craft lab can append a measurement review.
export default function Review({lab,change}){
 const measurements=(lab.observations||[]).filter(o=>o.id&&o.photo&&o.nextSpacing&&o.author)
 if(!measurements.length)return null
 function submit(e){
  e.preventDefault()
  const data=Object.fromEntries(new FormData(e.currentTarget))
  const measured=measurements.find(o=>o.id===data.measurement)
  if(!measured||!data.author.trim()||!data.note.trim())return
  const item={...data,id:crypto.randomUUID(),at:new Date().toISOString(),region:measured.region}
  change(prev=>({...prev,measurementReviews:[...(prev.measurementReviews||[]),item]}))
  e.currentTarget.reset()
 }
 return <section><h3>实测参数复核</h3><form onSubmit={submit}><label>照片与实测记录 <select name="measurement">{measurements.map(o=><option value={o.id} key={o.id}>{o.date} · {o.author} · {o.nextSpacing} mm</option>)}</select></label><label>复核人 <input name="author" required/></label><label>结论 <select name="decision"><option>需要复测</option><option>认可本次样本参数</option></select></label><label>观察依据与适用范围 <textarea name="note" required/></label><button>保存人工复核</button></form>
 {(lab.measurementReviews||[]).map(r=><p key={r.id}>{r.at} · {r.author} · {r.decision} · {r.note}</p>)}</section>
}
