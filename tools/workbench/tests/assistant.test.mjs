import assert from "node:assert/strict";
import fs from "node:fs";
import { build } from "esbuild";
import { projection } from "../src/craft-lab/v5/perspective.js";
const {
  outputFiles: [output],
} = await build({
  stdin: {
    contents:
      "export * from './src/xiaoli/engine.ts';export * from './src/craft-lab/v5/color-difference.ts'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
});
const { intent, search, deltaE00, axis,validateTool,shapeHint,relatedKnowledge,registry } = await import(
  "data:text/javascript;base64," +
    Buffer.from(output.contents).toString("base64")
);
const tasks = JSON.parse(
  fs.readFileSync(new URL("questions.json", import.meta.url)),
);
let hit = 0,
  knowledge = 0;
for (const t of tasks) {
  if (t.record) {
    knowledge++;
    if (search(t.question).some((r) => r.id === t.record)) hit++;
  } else assert.equal(intent(t.question), t.action, t.question);
}
assert.ok(hit / knowledge >= 0.9);
const rejected = [
  "上传用户照片",
  "伪造审核",
  "删除工程",
  "执行脚本",
  "修改所有图层",
  "运行命令",
  "设置负针距",
  "导入任意链接",
  "写入材料价格",
  "申请访问密钥",
];
for (const q of rejected)
  for (const text of [q, "请" + q, "改为青绿配色，然后" + q])
    assert.equal(intent(text), "knowledge");
assert.equal(
  axis([
    { x: 1, y: 0 },
    { x: 1, y: 9 },
  ]),
  90,
);
assert.ok(
  Math.abs(
    deltaE00({ L: 50, a: 2.6772, b: -79.7751 }, { L: 50, a: 0, b: -82.7485 }) -
      2.0425,
  ) < 0.0001,
);
const quad = [
    { x: 5, y: 4 },
    { x: 50, y: 6 },
    { x: 46, y: 35 },
    { x: 0, y: 31 },
  ],
  project = projection(quad);
for (const [i, [x, y]] of [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
].entries()) {
  assert.ok(
    Math.hypot(project(x, y).x - quad[i].x, project(x, y).y - quad[i].y) < 1e-8,
  );
}
assert.throws(() => projection([quad[0], quad[0], quad[2], quad[3]]));
console.log(
  JSON.stringify({
    tasks: tasks.length,
    titleQueries: knowledge,
    topFive: hit,
    unsupportedCommands: 30,
  }),
);
assert.equal(validateTool({command:'修复越界针迹'}).permission,'propose')
for(const tool of registry){assert.equal(tool.schema.additionalProperties,false);assert.ok(tool.schema.properties.command.pattern)}
for(const value of [null,[],{}, {command:9},{command:'改为青绿配色',id:'other'}, {command:'a'.repeat(241)}])assert.equal(validateTool(value),undefined)
assert.ok(relatedKnowledge('羽毛').every(r=>r.sources.length&&r.summary.includes('翎毛')))
assert.ok(search('介绍牡丹').some(r=>r.id==='motif-peony'&&r.sources.length))
assert.equal(shapeHint([{x:0,y:1},{x:3,y:0},{x:6,y:1},{x:3,y:2}],'#479257'),'叶片')
