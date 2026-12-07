const {chromium}=require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../dist');
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();
 res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({channel:'msedge'});try{
 const p=await b.newPage();await p.goto('http://127.0.0.1:'+server.address().port);

 const original=JSON.parse(fs.readFileSync(path.resolve(__dirname,"../sample.json")));
 const log=[];for(const n of [10000,50000,100000]){
 const strokes=Array.from({length:n},(_,i)=>{const v=original.stitches[i%original.stitches.length],tile=Math.floor(i/original.stitches.length),x=tile%40*35,y=Math.floor(tile/40)*20;return {...v,id:String(i),order:i,startMm:{x:v.startMm.x+x,y:v.startMm.y+y},endMm:{x:v.endMm.x+x,y:v.endMm.y+y}}});
 const buffer=Buffer.from(JSON.stringify({...original,stitches:strokes,stitchCount:n}));const start=Date.now();
 await p.locator("#file").setInputFiles({name:"stress.json",mimeType:"application/json",buffer});
 await p.getByRole("status").filter({hasText:n+" 针"}).waitFor({timeout:120000});
 const stats=await p.evaluate(async()=>{const c=document.querySelector("canvas");const gl=c.getContext("webgl2");if(!gl)throw Error("WebGL2 unavailable");await new Promise(r=>requestAnimationFrame(r));gl.finish();const t=performance.now();
 for(let i=0;i<20;i++){await new Promise(r=>requestAnimationFrame(r));gl.finish()}return {elapsedMs:performance.now()-t,width:c.width,height:c.height,heap:performance.memory?.usedJSHeapSize,browser:navigator.userAgent,gpu:gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL||gl.RENDERER)}});
 log.push({count:n,inputBytes:buffer.length,loadAndFirstFrameMs:Math.round(Date.now()-start-stats.elapsedMs),fps:Math.round(20000/stats.elapsedMs),...stats});fs.writeFileSync(path.resolve(__dirname,"benchmark.json"),JSON.stringify(log,null,2));console.log(n,log.at(-1).fps,"fps");}
 }finally{await b.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});