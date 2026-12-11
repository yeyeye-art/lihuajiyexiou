import core from "./records.json";
import motifs from "./motifs.json";
const records=[...core,...motifs];
import MiniSearch from "minisearch";
const tokens = (s: string) =>
  s.toLowerCase().match(/[a-z0-9]+|[\u3400-\u9fff]/g) || [];
const index = new MiniSearch({
  fields: ["title", "aliases","questions"],
  tokenize: tokens,
});
index.addAll(records.map((r) => ({ ...r, aliases: r.aliases.join(" "),questions:r.questions.join(" ") })));
export function search(question: string) {
  const hits = index.search(question);
  return hits
    .flatMap((h) =>
      records.filter(
        (r) =>
          r.id === h.id &&
          [r.title, ...r.aliases,...r.questions].some(
            (t) => t.length >= 2 && question.includes(t),
          ) &&
          r.sources.length,
      ),
    )
    .slice(0, 5);
}
const commands = [
 ["library",/^查找资产\s+.{1,100}$/],
 ["products",/^文创设计建议$/],
  ["globalPalette",/^设计整图配色$/],
  ["repair",/^修复越界针迹$/],
 ["parameters",/^查询已复核线距$/],
  ["tag",/^标注为(花瓣|叶片|枝干|羽毛|花蕊|未判定)$/],
  ["ensemble",/^推荐全作品针法$/],
  ["threads",/^匹配工程线材$/],
  ["samples",/^查找相似试绣$/],
  ["swatches",/^查看分区色板$/],
  ["trial", /^创建试绣任务$/],
  ["inspect", /^(分析|查看)(当前)?(作品|工程|区域)$/],
  [
    "plan",
    /^(推荐(花瓣|区域)?针法|比较方案|简化工艺|改为叶脉方向)$/,
  ],
  ["palette", /^(改为|推荐)(青绿|梨白|朱砂)配色$/],
  ["diagnose", /^(检查|诊断)(当前)?针迹(问题)?$/],
  ["trials", /^(查询|查看)(上次|历史)?试绣(记录)?$/],
  ["report", /^生成工艺说明书$/],
  ["simulation", /^预览丝线仿真$/],
  ["export", /^导出工程$/],
] as const;
const proposals=new Set(['globalPalette','repair','tag','trial','plan','palette'])
const regional=new Set(['repair','parameters','tag','threads','samples','swatches','trial','plan','palette','diagnose'])
export const registry=commands.map(([name,pattern])=>({
 name,pattern,permission:proposals.has(name)?'propose':'read',
 scope:name==='globalPalette'?'editable-regions':regional.has(name)?'region':'project',
 schema:{type:'object',properties:{command:{type:'string',pattern:pattern.source,maxLength:240}},required:['command'],additionalProperties:false}
}))
export function validateTool(value:unknown){
 if(!value||typeof value!=='object'||Object.keys(value).length!==1||!('command' in value)||typeof value.command!=='string'||value.command.length>240)return undefined
 const text=value.command
 return registry.find(tool=>tool.pattern.test(text))
}
export function intent(q: string) {
  const text = q
    .trim()
    .replace(/^(?:小梨[，, ]*)?(?:请问|请)?(?:帮我|帮忙)?/, "")
    .replace(/[。？！?!]$/, "");
  return validateTool({command:text})?.name || "knowledge";
}
export function axis(points: { x: number; y: number }[]) {
  const n = points.length,
    mean = points.reduce((a, p) => ({ x: a.x + p.x / n, y: a.y + p.y / n }), {
      x: 0,
      y: 0,
    });
  let xx = 0,
    xy = 0,
    yy = 0;
  for (const p of points) {
    const x = p.x - mean.x,
      y = p.y - mean.y;
    xx += x * x;
    xy += x * y;
    yy += y * y;
  }
  return Math.round(((Math.atan2(2 * xy, xx - yy) * 90) / Math.PI + 180) % 180);
}

export function describeGeometry(
  outer: { x: number; y: number }[],
  holes: (typeof outer)[],
) {
  const rings = [outer, ...holes];
  const area = (r: typeof outer) =>
    Math.abs(
      r.reduce((s, p, i) => {
        const q = r[(i + 1) % r.length];
        return s + p.x * q.y - q.x * p.y;
      }, 0),
    ) / 2;
  const perimeter = rings.reduce(
    (total, r) =>
      total +
      r.reduce((s, p, i) => {
        const q = r[(i + 1) % r.length];
        return s + Math.hypot(q.x - p.x, q.y - p.y);
      }, 0),
    0,
  );
  return (
    "面积 " +
    (area(outer) - holes.reduce((s, h) => s + area(h), 0)).toFixed(1) +
    " mm² · 周长 " +
    perimeter.toFixed(1) +
    " mm · " +
    holes.length +
    " 个孔洞 · " +
    rings.reduce((n, r) => n + r.length, 0) +
    " 个轮廓节点 · 数字轮廓复杂度 "+Math.round(100*(1-Math.min(1,4*Math.PI*Math.max(0,area(outer)-holes.reduce((s,h)=>s+area(h),0))/Math.max(1e-9,perimeter**2))))+"/100（同周长圆为零） · 主轴 " +
    axis(outer) +
    "°"
  );
}







export function shapeHint(points:{x:number;y:number}[],color:string){
 const theta=axis(points)*Math.PI/180
 const u=points.map(p=>p.x*Math.cos(theta)+p.y*Math.sin(theta)),v=points.map(p=>-p.x*Math.sin(theta)+p.y*Math.cos(theta))
 const extent=(a:number[])=>a.reduce((s,n)=>Math.max(s,n),-Infinity)-a.reduce((s,n)=>Math.min(s,n),Infinity)
 const ratio=extent(u)/Math.max(1e-6,extent(v)),red=parseInt(color.slice(1,3),16),green=parseInt(color.slice(3,5),16),blue=parseInt(color.slice(5,7),16)
 if(ratio>4)return '枝干'
 if(ratio>1.4&&green>red&&green>=blue)return '叶片'
 if(ratio<2.8&&red>green*1.12&&red>blue*1.05)return '花瓣'
 return '未判定'
}
export function relatedKnowledge(tag:string){
 const relation:Record<string,string[]>={花瓣:['stitch-santao','stitch-tao'],羽毛:['stitch-santao'],枝干:['stitch-gun'],叶片:['stitch-plain'],花蕊:['stitch-dazi']}
 return (relation[tag]||[]).flatMap(id=>core.filter(row=>row.id===id))
}
