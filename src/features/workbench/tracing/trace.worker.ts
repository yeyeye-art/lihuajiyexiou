import {segment,type MapResult} from './segment'
import {correct} from './correct'
import {outlines} from './outline'
let map:MapResult,history:MapResult[]=[],redo:MapResult[]=[]
self.onmessage=e=>{
 try{
 const t=performance.now(),{data,width,height,colors,locked,mono,area}=e.data
 let next:MapResult
 if(data){
   self.postMessage({status:'正在分色并识别连通区域'})
   next=segment(data,width,height,colors,locked,mono)
 }else if(e.data.undo)next=history[history.length-1]
 else if(e.data.redo)next=redo[redo.length-1]
 else next=correct(map,e.data.edit)
 const t2=performance.now()
 self.postMessage({status:'正在追踪外边界与孔洞'})
 const regions=outlines(next,area)
 if(data){history=[];redo=[]}
 else if(e.data.undo){history.pop();redo.push(map)}
 else if(e.data.redo){redo.pop();history.push(map)}
 else {history=[...history,map].slice(-8);redo=[]}
 map=next
 self.postMessage({regions,times:[t2-t,performance.now()-t2],undo:history.length,redo:redo.length})
 }catch(e){self.postMessage({error:(e as Error).message})}
}
