import test from 'node:test'
import assert from 'node:assert/strict'
import {segment} from '../../src/features/workbench/tracing/segment.ts'
const img=new Uint8ClampedArray(5*3*4)
for(const [x,y,r,g,b,a] of [[0,0,200,0,0,255],[0,1,200,0,0,128],[1,1,0,180,0,255],[4,2,200,0,0,255]])img.set([r,g,b,a],4*(y*5+x))
test('independent four-connected components, transparency, adjacency and locked palette',()=>{
 const m=segment(img,5,3,4,['#c80000'])
 assert.equal(m.regions.length,3)
 assert.equal(m.labels[0],m.labels[5]);assert.notEqual(m.labels[0],m.labels[14]);assert.equal(m.labels[1],0)
 assert.equal(m.regions[0].color,'#c80000');assert.deepEqual(m.regions[0].neighbors,[2]);assert.equal(m.regions[0].opacity,383/510)
})
import {outlines} from '../../src/features/workbench/tracing/outline.ts'
test('a rectangular ring preserves its reversed inner loop and exact corners',()=>{
 const labels=new Int32Array([1,1,1,1,1,0,0,1,1,1,1,1])
 const [r]=outlines({width:4,height:3,labels,regions:[{id:1,color:'#010101',opacity:1,area:10,neighbors:[]}]},1)
 assert.equal(r.holes,1);assert.equal(r.d.split('Z').length,3);assert.ok(r.nodes<=10)
})
