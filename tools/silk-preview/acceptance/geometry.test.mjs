import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { adaptRegionsToRenderScene,updateRegionInScene } from '../src/rendering/adapter/stitch-render-adapter.ts';
import {createThreadRibbonGeometry,buildThreadInstances} from '../src/rendering/geometry/thread-ribbon.ts';
const knot={id:'k',regionId:'bud',batchId:'seed',positionMm:{x:50,y:6},knotSizeMm:.4,order:2};
const needle={id:'s',regionId:'leaf',batchId:'leaf-a',startMm:{x:2,y:4},endMm:{x:7,y:10},kind:'surface',order:0};
const leaf={id:'leaf',name:'叶',color:'#668855',stitchSegments:[needle,{...needle,id:'jump',kind:'travel'}],knots:[]};
const bud={id:'bud',name:'蕊',color:'#fff111',stitchSegments:[],knots:[knot]};
test('drawing keeps the input, skips back-side travel and includes a knot-only batch',()=>{
  const input=[leaf,bud], before=structuredClone(input),scene=adaptRegionsToRenderScene(input);
  assert.deepEqual(input,before);assert.deepEqual(scene,adaptRegionsToRenderScene(input));
  assert.equal(scene.totalStitches,1);assert.equal(scene.batches[1].knots.length,1);
  assert.equal(updateRegionInScene(scene,{...leaf,stitchSegments:[]}).bounds.maxX,50);
});
test('instanced ribbon reaches the original millimeter endpoints',()=>{
  const scene=adaptRegionsToRenderScene([leaf,bud]),geo=createThreadRibbonGeometry(),mat=new THREE.MeshStandardMaterial();
  const {threadMesh}=buildThreadInstances(scene,geo,mat,.1);
  const m=new THREE.Matrix4();threadMesh.getMatrixAt(0,m);
  const v=geo.getAttribute('position');
  for(const [i,p] of [[0,needle.startMm],[v.count-2,needle.endMm]]){
    const center=new THREE.Vector3().fromBufferAttribute(v,i).lerp(new THREE.Vector3().fromBufferAttribute(v,i+1),.5).applyMatrix4(m);
    assert.ok(center.distanceTo(new THREE.Vector3(p.x*.1,0,p.y*.1))<1e-6);
  }
});
