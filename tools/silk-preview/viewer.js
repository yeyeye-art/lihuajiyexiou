import {EmbroideryScene} from './src/rendering/scene/embroidery-scene';
import {adaptRegionsToRenderScene} from './src/rendering/adapter/stitch-render-adapter';
import {renderSceneToCanvas} from './src/rendering/geometry/canvas-renderer';
import sample from './sample.json';
const el=id=>document.getElementById(id);
let renderer,canvas,scene,flat=false,label='';
function load(plan){
  if(plan.format!=='lihuaji-stitch'||!Array.isArray(plan.stitches))throw Error('请选择工作台导出的针迹 JSON');
  const knots=plan.knots??[];
  const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
  if(!Array.isArray(knots)||plan.stitches.some(s=>!point(s?.startMm)||!point(s?.endMm))||knots.some(k=>!point(k?.positionMm)||!(k.knotSizeMm>0)))throw Error('针迹坐标无效');
  scene=adaptRegionsToRenderScene([{id:'preview',name:plan.regionName,color:'#657d62',stitchSegments:plan.stitches,knots}]);
  label=plan.regionName||'绣稿';draw();
}
function paint(c){const b=scene.bounds;renderSceneToCanvas(c.getContext('2d'),scene,{canvasWidth:c.width,canvasHeight:c.height,mmPerPixel:Math.max(.001,(b.maxX-b.minX)/(.9*c.width),(b.maxY-b.minY)/(.9*c.height))});}
function draw(){
  renderer?.dispose();renderer=null;
  canvas=document.createElement('canvas');canvas.width=900;canvas.height=640;document.querySelector('main').replaceChildren(canvas);
  if(!flat){try{renderer=new EmbroideryScene(canvas);renderer.loadScene(scene);renderer.updateLighting({lightDirectionDeg:+el('light').value});renderer.startRenderLoop();
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();flat=true;draw()},{once:true});
  }catch{flat=true;draw();return}}
  else paint(canvas);
  el('light').disabled=flat;el('mode').textContent=flat?'尝试三维预览':'切换二维预览';el('status').textContent=label+' · '+scene.totalStitches+' 针 · '+scene.totalKnots+' 个结粒';
}
el('file').onchange=async e=>{try{const f=e.target.files[0];if(f)load(JSON.parse(await f.text()))}catch(err){el('status').textContent=err.message}};
el('light').oninput=e=>renderer?.updateLighting({lightDirectionDeg:+e.target.value});
el('mode').onclick=()=>{flat=!flat;draw()};
el('save').onclick=()=>{const a=document.createElement('a');a.download='针迹预览.png';if(renderer)a.href=renderer.exportImage(2048,2048);else{const c=document.createElement('canvas');c.width=c.height=2048;paint(c);a.href=c.toDataURL()}a.click()};
load(sample);
