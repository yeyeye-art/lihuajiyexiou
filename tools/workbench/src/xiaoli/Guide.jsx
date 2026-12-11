import {axis} from './engine';
import {centerPath} from './centerPath';
import React,{useState} from 'react'
import {regionMillimeters} from '../pro-editor/tracing/regionMillimeters'
export default function Guide({project,object,onChange}){
 const [points,setPoints]=useState([])
 let outer,holes
 try{({outer,holes}=regionMillimeters(project,object))}catch{return null}
 const bounds=outer.reduce((a,p)=>[Math.min(a[0],p.x),Math.min(a[1],p.y),Math.max(a[2],p.x),Math.max(a[3],p.y)],[Infinity,Infinity,-Infinity,-Infinity])
 const automatic=centerPath(outer,holes,axis(outer))
 const rings=[outer,...holes].map(r=>r.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join('')+'Z').join(' ')
 function pick(e){
  const svg=e.currentTarget,pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY
  const v=pt.matrixTransform(svg.getScreenCTM().inverse()),next=points.length<8?[...points,{x:v.x,y:v.y}]:[{x:v.x,y:v.y}]
  setPoints(next)
  if(next.length===1){onChange(null);return}
  const a=next[0],b=next.at(-1)
  if(Math.hypot(a.x-b.x,a.y-b.y)>.01)onChange((Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI+180)%180,next)
 }
 return <details><summary>手动丝理引导线</summary><p>虚线为轮廓推算的中心路径。可沿叶脉依次点选二至八个控制点，再生成针法候选。</p><svg width="100%" height="110" viewBox={[bounds[0]-1,bounds[1]-1,bounds[2]-bounds[0]+2,bounds[3]-bounds[1]+2].join(' ')} onClick={pick}><path d={rings} fill={object.fillColor} fillRule="evenodd"/>{points.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r=".5"/>)}{<polyline fill="none" stroke="#192c29" strokeDasharray=".6 .6" strokeWidth=".35" points={(points.length?points:automatic).map(v=>v.x+","+v.y).join(" ")}/ >}{points.length===2&&<line x1={points[0].x} y1={points[0].y} x2={points[1].x} y2={points[1].y} stroke="#192c29" strokeWidth=".4"/>}</svg><button onClick={()=>{setPoints([]);onChange(null)}}>恢复自动主轴</button></details>
}

