import test from 'node:test';
import assert from 'node:assert/strict';
import { segment } from '../../src/features/workbench/tracing/segment.ts';
const img = new Uint8ClampedArray(5 * 3 * 4);
for (const [x, y, r, g, b, a] of [
  [0, 0, 200, 0, 0, 255],
  [0, 1, 200, 0, 0, 128],
  [1, 1, 0, 180, 0, 255],
  [4, 2, 200, 0, 0, 255],
])
  img.set([r, g, b, a], 4 * (y * 5 + x));
test('independent four-connected components, transparency, adjacency and locked palette', () => {
  const m = segment(img, 5, 3, 4, ['#c80000']);
  assert.equal(m.regions.length, 3);
  assert.equal(m.labels[0], m.labels[5]);
  assert.notEqual(m.labels[0], m.labels[14]);
  assert.equal(m.labels[1], 0);
  assert.equal(m.regions[0].color, '#c80000');
  assert.deepEqual(m.regions[0].neighbors, [2]);
  assert.equal(m.regions[0].opacity, 383 / 510);
});
import { outlines } from '../../src/features/workbench/tracing/outline.ts';
test('a rectangular ring preserves its reversed inner loop and exact corners', () => {
  const labels = new Int32Array([1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1]);
  const [r] = outlines(
    {
      width: 4,
      height: 3,
      labels,
      regions: [{ id: 1, color: '#010101', opacity: 1, area: 10, neighbors: [] }],
    },
    1,
  );
  assert.equal(r.holes, 1);
  assert.equal(r.d.split('Z').length, 3);
  assert.ok(r.nodes <= 10);
});
import { correct } from '../../src/features/workbench/tracing/correct.ts';
test('merge, split, recolor and brush change the selected label only', () => {
  const before = segment(img, 5, 3, 4);
  const after = correct(before, { kind: 'merge', id: 1, other: 2 });
  assert.equal(after.regions.length, 2);
  assert.equal(after.labels[14], before.labels[14]);
  const split = correct(after, {
    kind: 'split',
    id: 1,
    line: [
      [0.9, 0],
      [0.9, 3],
    ],
  });
  assert.equal(split.regions.length, 3);
  const recolor = correct(split, { kind: 'color', id: 1, color: '#113355' });
  assert.equal(recolor.regions.find((r) => r.id === 1).color, '#113355');
  const removed = correct(recolor, { kind: 'delete', id: 1 });
  assert.ok(!removed.labels.includes(1));
  assert.equal(before.regions.length, 3);
});
import { maskPixels } from '../../src/features/workbench/tracing/mask.ts';
import { regionMillimeters } from '../../src/features/workbench/tracing/regionMillimeters.ts';
test('fabric conversion follows the editor transform and preserves a reflected hole',()=>{
  const project={fabric:{width:100,height:60},settings:{canvasWidth:200,canvasHeight:240}};
  const obj={trace:{},pathData:'M0 0L10 0L10 10L0 10ZM2 2L2 4L4 4L4 2Z',
    transform:{x:40,y:20,rotation:90,scaleX:-1,scaleY:2}};
  const {outer,holes}=regionMillimeters(project,obj);
  assert.deepEqual(outer[0],{x:20,y:5});assert.equal(holes.length,1);
  assert.ok(Math.abs(outer[2].x-10)<1e-7 && Math.abs(outer[2].y-2.5)<1e-7);
});
test('erasing a bridge creates separate editable IDs and retains the largest island ID', () => {
  const rgba = new Uint8ClampedArray(9 * 4).fill(255);
  const map = segment(rgba,9,1,4);
  const result = correct(map,{kind:'erase',id:1,line:[[2,0]],radius:.4});
  assert.equal(result.regions.length,2);
  assert.equal(result.labels[8],1);
  assert.notEqual(result.labels[0],1);
  assert.equal(result.labels[2],0);
  assert.deepEqual(result.regions.map(r=>r.area).sort((a,b)=>a-b),[2,6]);
  assert.equal(map.regions.length,1);
});
test('freehand split follows its bend and conserves the original area', () => {
  const map = segment(new Uint8ClampedArray(5 * 5 * 4).fill(255), 5, 5, 4);
  const cut = (line) => correct(map, { kind: 'split', id: 1, line });
  const straight = cut([
      [2, 0],
      [2, 5],
    ]),
    bent = cut([
      [2, 0],
      [4, 2],
      [2, 5],
    ]);
  assert.notDeepEqual(bent.labels, straight.labels);
  assert.equal(
    bent.regions.reduce((n, r) => n + r.area, 0),
    25,
  );
});
import {
  encode,
  decode,
  smooth,
  checkGeometry,
} from '../../src/features/workbench/tracing/curves.ts';
test('curve controls round-trip, stair edges smooth and structural corners stay sharp', () => {
  const box = 'M0 0L12 0L12 9L0 9Z';
  assert.equal(encode(smooth(decode(box), 100)), box);
  const curved = encode(smooth(decode('M0 0L10 0L10 1L11 1L11 12L0 12Z'), 100));
  assert.match(curved, /C/);
  assert.equal(encode(decode(curved)), curved);
  checkGeometry(decode(curved));
  assert.throws(() => checkGeometry(decode('M0 0L10 10L0 9L12 0Z')));
});
test('local colour separation keeps other IDs and pixel ownership; palette replacement preserves geometry', () => {
  const bytes = new Uint8ClampedArray([255, 0, 0, 255, 0, 128, 0, 255, 13, 90, 50, 255]);
  const input = {
    width: 3,
    height: 1,
    labels: new Int32Array([1, 1, 2]),
    regions: [
      { id: 1, area: 2, color: '#ff0000', opacity: 1, neighbors: [2] },
      { id: 2, area: 1, color: '#ff0000', opacity: 1, neighbors: [1] },
    ],
  };
  const local = correct(input, { kind: 'local', id: 1, colors: 4 }, bytes);
  assert.equal(local.regions.length, 3);
  assert.equal(local.labels[2], 2);
  assert.deepEqual([...input.labels], [1, 1, 2]);
  const matched = correct(input, { kind: 'palette', id: 1 });
  assert.equal(matched.regions[0].color, '#c95a4a');
  assert.ok(
    correct(input, { kind: 'replace', id: 1, color: '#ab2140' }).regions.every(
      (r) => r.color === '#ab2140',
    ),
  );
  assert.throws(
    () => correct(input, { kind: 'geometry', id: 1, geometry: 'M0 0L3 0L0 1Z' }, undefined, bytes),
    /相邻/,
  );
});
test('removing a white border keeps the enclosed white centre; undo can use the original RGBA', () => {
  const pixels = new Uint8ClampedArray(7 * 7 * 4).fill(255);
  for (let y = 1; y < 6; y++)
    for (let x = 1; x < 6; x++)
      if (x === 1 || x === 5 || y === 1 || y === 5)
        pixels.fill(0, 4 * (7 * y + x), 4 * (7 * y + x) + 3);
  maskPixels(pixels, 7, 7, { auto: true, tolerance: 4, marks: [] });
  assert.equal(pixels[3], 0);
  assert.equal(pixels[4 * 24 + 3], 255);
});
