const {chromium}=require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(process.env.WORKBENCH_DIST || 'dist');
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();
 res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({channel:'msedge'});try{
 for(const name of ['梨花花瓣','双向叶片','多批次牡丹','鸟羽细节','完整花鸟']){
 const dir=path.resolve(process.env.OUTPUT_DIR || 'gallery',name);fs.mkdirSync(dir,{recursive:true});
 const p=await b.newPage();await p.goto('http://127.0.0.1:'+server.address().port);
 const image=await p.evaluate(name=>{
   const c=document.createElement('canvas');c.width=160;c.height=100;const g=c.getContext('2d');
   function oval(x,y,a,b,angle,color){g.fillStyle=color;g.beginPath();g.ellipse(x,y,a,b,angle,0,2*Math.PI);g.fill()}
   function flower(x,y,s){for(let i=0;i<5;i++){const t=i*Math.PI*2/5;oval(x+s*Math.cos(t),y+s*Math.sin(t),s,s*.55,t,'#dca0ac')}oval(x,y,s*.42,s*.42,0,'#c99539')}
   function feather(x,y){oval(x,y,30,9,-.55,'#627f83');for(let j=-3;j<=3;j++)oval(x+j*6,y-j*3,5,.9,-1.1,'#d6cdb2')}
   if(name==='梨花花瓣')oval(80,50,33,17,-.6,'#e4cdb3');
   if(name==='双向叶片'){oval(52,48,25,11,.55,'#67835a');oval(106,46,26,12,-.65,'#879c7c')}
   if(name==='多批次牡丹'){flower(80,50,21);flower(80,50,12)}
   if(name==='鸟羽细节')feather(80,50);
   if(name==='完整花鸟'){flower(42,46,16);oval(102,57,21,14,-.3,'#70878c');oval(118,43,10,10,0,'#70878c');oval(122,40,2,2,0,'#37352f');feather(87,68)}
   return c.toDataURL().split(',')[1];
 },name);
 const bytes=Buffer.from(image,'base64');fs.writeFileSync(path.join(dir,'输入.png'),bytes);
 await p.getByRole('button',{name:'智能描摹',exact:true}).first().click();
 await p.getByLabel('打开描摹素材').setInputFiles({name:name+'.png',mimeType:'image/png',buffer:bytes});
 await p.getByText('生成独立区域',{exact:true}).click();await p.getByText(/个独立区域 · 分区/).waitFor();
 await p.getByText('将独立对象加入工程',{exact:true}).click();await p.getByRole('button',{name:'工艺设计',exact:true}).click();
 const select=p.getByLabel('工程区域'),ids=await select.locator('option').evaluateAll(opts=>opts.map(o=>o.value));let count=0;
 for(const [index,id] of ids.entries()){
 await select.selectOption(id);if(name==='多批次牡丹')await p.getByRole('button',{name:'套针',exact:true}).click();
 if(name==='双向叶片')await p.getByRole('slider').first().fill(index%2?'140':'35');
 await p.getByText('生成针迹',{exact:true}).click();await p.getByText(/生成 [0-9]+ 针/).waitFor();
 const n=Number((await p.getByText(/生成 [0-9]+ 针/).innerText()).match(/生成 (\d+) 针/)[1]);count+=n;}
 await p.getByRole('button',{name:'丝线仿真',exact:true}).click();await p.getByText(new RegExp('针迹: '+count+'\\b')).waitFor();
 async function download(button,file){const wait=p.waitForEvent('download');await p.getByRole('button',{name:button,exact:true}).click();await(await wait).saveAs(path.join(dir,file))}
 await download('导出','示例.lhdesign');const info=JSON.parse(fs.readFileSync(path.join(dir,'示例.lhdesign'))).project;
 fs.writeFileSync(path.join(dir,'针迹.json'),JSON.stringify(Object.values(info.stitchPlans).map(v=>v.region)));
 await download('导出PNG','仿真.png');const angle=p.getByRole('slider');await angle.nth((await angle.count())-2).fill('25');await download('导出PNG','侧光.png');
 await p.locator('canvas').hover();await p.mouse.wheel(0,-550);await p.waitForTimeout(250);await download('导出PNG','特写.png');
 await p.getByText('切换二维预览',{exact:true}).click();await download('导出PNG','二维.png');
 console.log(name,ids.length,count);await p.close();
 }
 }finally{await b.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
