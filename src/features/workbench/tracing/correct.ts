import type { MapResult, Region } from './segment'
type XY=[number,number]
export type Edit={kind:'merge'|'split'|'delete'|'paint'|'erase'|'color'|'new';id:number;other?:number;line?:XY[];color?:string;radius?:number}
export function correct(input:MapResult,edit:Edit):MapResult{
 const {width,height}=input,labels=input.labels.slice()
 const old=new Map(input.regions.map(r=>[r.id,r]))
 const src=old.get(edit.id)
 if(!src&&edit.kind!=='new')throw Error('请先选择区域')
 const fresh=input.regions.reduce((n,r)=>Math.max(n,r.id),0)+1
 if(edit.kind==='merge'&&!src?.neighbors.includes(edit.other!))throw Error('只能合并相邻区域')
 if(edit.kind==='new'||edit.kind==='split')old.set(fresh,{id:fresh,color:src?.color||'#597658',area:0,neighbors:[],opacity:src?.opacity??1})
 if(edit.kind==='color'&&src)old.set(src.id,{...src,color:edit.color!})
 const line=edit.line||[]
 if(edit.kind==='split'){
  if(line.length<2)throw Error('请从区域一侧拖到另一侧')
  const [a,b]=[line[0],line[line.length-1]];let changed=0
  for(let i=0;i<labels.length;i++)if(labels[i]===edit.id&&((i%width+.5-a[0])*(b[1]-a[1])-(Math.floor(i/width)+.5-a[1])*(b[0]-a[0]))>0){labels[i]=fresh;changed++}
  if(!changed||changed===src?.area)throw Error('分割线需穿过所选区域')
 }else if(edit.kind==='delete'||edit.kind==='merge'){
  const from=edit.kind==='delete'?edit.id:edit.other!,to=edit.kind==='delete'?0:edit.id
  for(let i=0;i<labels.length;i++)if(labels[i]===from)labels[i]=to
 }else if(['paint','erase','new'].includes(edit.kind)){
  const radius=edit.radius||2,to=edit.kind==='new'?fresh:edit.kind==='erase'?0:edit.id
  function dot(x:number,y:number){for(let j=Math.max(0,Math.floor(y-radius));j<Math.min(height,y+radius+1);j++)for(let k=Math.max(0,Math.floor(x-radius));k<Math.min(width,x+radius+1);k++){
   if((k-x)**2+(j-y)**2>radius**2)continue
   const i=j*width+k
   if(edit.kind==='erase'?labels[i]===edit.id:!labels[i])labels[i]=to
  }}
  line.forEach(([x,y],i)=>{const [sx,sy]=line[Math.max(0,i-1)],steps=Math.max(1,Math.ceil(Math.hypot(x-sx,y-sy)))
   for(let t=1;t<=steps;t++)dot(sx+(x-sx)*t/steps,sy+(y-sy)*t/steps)})
 }
 const areas=new Map<number,number>(),adj=new Map<number,Set<number>>()
 for(let i=0;i<labels.length;i++){const v=labels[i];if(!v)continue;areas.set(v,(areas.get(v)||0)+1)
  for(const b of [i%width?labels[i-1]:0,i>=width?labels[i-width]:0])if(b&&v!==b){
    if(!adj.has(v))adj.set(v,new Set());if(!adj.has(b))adj.set(b,new Set());adj.get(v)!.add(b);adj.get(b)!.add(v)}}
 const regions:Region[]=[...areas].map(([id,area])=>({...old.get(id)!,area,neighbors:[...(adj.get(id)||[])]}))
 return {width,height,labels,regions}
}
