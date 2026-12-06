import {segment} from './segment'
import {outlines} from './outline'
self.onmessage=e=>{
 try{
 const {data,width,height,colors,locked,mono,area}=e.data
 const t=performance.now()
 self.postMessage({status:'正在分色并识别连通区域'})
 const map=segment(data,width,height,colors,locked,mono)
 const t2=performance.now()
 self.postMessage({status:'正在追踪外边界与孔洞'})
 const regions=outlines(map,area)
 self.postMessage({regions,times:[t2-t,performance.now()-t2],width,height})
 }catch(e){self.postMessage({error:(e as Error).message})}
}
