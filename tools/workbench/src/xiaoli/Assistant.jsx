import {repair,palettes,rules,RULE_VERSION} from './refinements.js';
import Guide from './Guide.jsx';
import {hexDelta00} from '../craft-lab/v5/color-difference';
import { leafPlan } from "./leaf";
import Model from "./Model.jsx";
import { useState, useEffect } from "react";
import { useProjectStore } from "../store/projectStore";
import { regionMillimeters } from "../pro-editor/tracing/regionMillimeters";
import { buildPlan } from "../workbench/stitch-design/plan";
import { visiblePlans, signature } from "../rendering/adapter/projectPlans";
import { diagnoseStitches } from "../embroidery/diagnostics/boundary-check";
import { axis, intent, search, shapeHint, relatedKnowledge, describeGeometry } from "./engine";
import { exportProject } from "../pro-editor/utils/projectIO";
import { report, planHash } from "../craft-lab/v5/output.js";
import "./panel.css";
const examples = [
  "分析当前作品",
  "介绍套针",
  "推荐花瓣针法",
  "改为叶脉方向",
  "改为青绿配色",
  "检查针迹问题",
  "修复越界针迹",
  "查询上次试绣","查看分区色板","查找相似试绣",
  "生成工艺说明书",
  "预览丝线仿真",
  "导出工程","推荐全作品针法","设计整图配色","匹配工程线材","查询已复核线距",
  "创建试绣任务","文创设计建议","查找资产 梨花",
];
const colors = {
  青绿: ["#C8D6C9", "#7B9480", "#3F5A4F"],
  梨白: ["#EDE9DF", "#C8D6C9", "#7B9480"],
  朱砂: ["#C95A4A", "#EDE9DF", "#3F5A4F"],
};
export default function Assistant({ navigate, mode }) {
  const store = useProjectStore(),
    p = store.project;
  const [guide,setGuide]=useState(null);
  const [open, show] = useState(false),
    [id, target] = useState(""),
    [q, ask] = useState(""),
    [message, tell] = useState(""),
    [links, cite] = useState([]),
    [options, propose] = useState([]);
  useEffect(() => {
    target("");setGuide(null);
    propose([]);
    tell("");
    cite([]);
  }, [store.selectedObjectIds, mode]);
  if (!p) return null;
  const objects = p.layers
    .filter((l) => l.visible && !l.locked)
    .flatMap((l) => l.objects)
    .filter((o) => o.trace && o.pathData);
  const selected =
    id ||
    (store.selectedObjectIds.length === 1 && store.selectedObjectIds[0]) ||
    "";
  const o = objects.find((x) => x.id === selected);
  function clear() {
    propose([]);
    cite([]);
    tell("");
  }
  async function run(text) {
    clear();
    ask(text);
    try {
      const plans = visiblePlans(p),
        action = intent(text);
      if(action==='library'){const {localSearch}=await import('../library/store');const hits=await localSearch(text.slice(text.indexOf('查找资产')+4).trim());tell(hits.map(r=>r.name+' · '+r.kind+' · '+r.rights).join('\n')||'本机资料库暂无匹配资产');return}
      if(action==='products'){const rows=p.products||[];tell(rows.length?rows.map(q=>q.name+' · '+q.w+' × '+q.h+' mm · '+(q.kind==='fan'?'建议在圆弧边缘预留装框空间':q.kind==='bag'||q.kind==='clutch'?'建议分别核对正反面及提手位置':'建议检查预留边缘与纹样比例')+' · 当前正面 '+q.front.items.length+' 个纹样').join('\n'):'请在文创设计中从已保存的针迹创建产品');return}
      if(action==='globalPalette'){
        if(!objects.length)throw Error('请先生成描摹区域')
        propose(palettes(objects).map(v=>({...v,project:p,anchor:o?.id})))
        tell('作用范围为下列可见且未锁定的描摹区域，按原色亮度分配角色。');return
      }
      if(action==='ensemble'){
        if(objects.length>40)throw Error('请分批分析，每次最多 40 个区域')
        const suggestions=objects.map(obj=>{
          const {outer,holes}=regionMillimeters(p,obj)
          return obj.name+' · '+(holes.length?'先核对孔洞边界，再比较齐针与套针':'先生成齐针作基准，再比较细节方案')+' · 主轴 '+axis(outer)+'°'
        });tell(suggestions.join('\n')||'当前工程暂无可分析的描摹区域');return
      }
      if (action === "knowledge") {
        const hits = search(text);
        cite(hits);
        tell(
          hits.length
            ? "资料来源见下方。"
            : "资料不足，或当前工作台不支持这条指令。",
        );
        return;
      }
      if (action === "inspect") {
        tell(
          p.name +
            " · " +
            p.fabric.width +
            " × " +
            p.fabric.height +
            " mm · " +
            objects.length +
            " 个可编辑描摹区域 · " +
            plans.length +
            " 个有效计划" +
            (o
              ? " · " +
                o.name +
                " · " +
                (() => {
                  const { outer, holes } = regionMillimeters(p, o);
                  return (
                    describeGeometry(outer, holes) + " · 物象候选 "+(o.semanticLabel||shapeHint(outer,o.fillColor))+"（可修正）" +
                    " · " +
                    (o.trace?.neighbors?.length || 0) +
                    " 个相邻分区"
                  );
                })()
              : ""),
        );
        return;
      }
      if (action === "trials") {
        const lab = p.craftLab;
        const lines = (lab?.trials || []).map(
          (t) => t.name + " · " + t.status + " · " + t.note,
        );
        for (const observation of lab?.observations || []) {
          if (!o || observation.region === o.id)
            lines.push(
              "制作人记录 · " +
                (observation.author || "未署名") +
                " · " +
                (observation.note || "") +
                (observation.nextSpacing
                  ? " · 调整后 " + observation.nextSpacing + " mm"
                  : ""),
            );
        }
        tell(lines.join("\n") || "暂无试绣档案。");
        return;
      }
      if (action === "simulation") {
        navigate("simulation");
        return;
      }
      if (action === "export") {
        exportProject(p);
        return;
      }
      if (action === "report") {
        if (!plans.length) throw Error("请先生成区域针迹");
        const pdf = report(
          p,
          plans,
          p.craftLab || { materials: [], trials: [], reviews: [] },
          await planHash(p, plans),
        );
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([pdf], { type: "application/pdf" }),
        );
        a.download = p.name + "-工艺说明书.pdf";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        tell("已生成当前工程的工艺说明书");
        return;
      }
      if (
        o &&
        p.layers.flatMap((l) => l.objects).filter((obj) => obj.id === o.id)
          .length !== 1
      )
        throw Error("区域编号重复，请先修复工程");
      if (!o) throw Error("请明确选择一个可编辑的描摹区域");
      const { outer, holes } = regionMillimeters(p, o),
        angle = guide?.object===o&&guide.project===p?guide.angle:axis(outer),
        before = plans.find((r) => r.id === o.id);
      if (action === "diagnose") {
        if (!before) throw Error("该区域暂无有效计划");
        const d = diagnoseStitches(before.stitchSegments, o.id, outer, holes);
        tell(
          d.issues.map((i) => i.message).join("\n") ||
            "当前针迹通过已实现的几何检查",
        );
        return;
      }
      if(action==='parameters'){
        const lab=p.craftLab||{},latest=new Map((lab.measurementReviews||[]).map(r=>[r.measurement,r]))
        const matches=(lab.observations||[]).filter(r=>r.region===o.id&&r.photo&&r.nextSpacing&&latest.get(r.id)?.decision==='认可本次样本参数')
        tell(matches.map(r=>r.nextSpacing+' mm · '+r.date+' · 制作人 '+r.author+' · 复核 '+latest.get(r.id).author+' · '+latest.get(r.id).note).join('\n')||'暂无当前区域带实物照片和人工复核的参数。');return
      }
      if(action==='repair'){
        if(!before)throw Error('该区域暂无有效计划')
        const result=repair(before,outer,holes)
        if(!result.count){tell('当前计划没有需要修复的几何问题');return}
        propose([{project:p,id:o.id,region:result.region,blocked:!!result.remaining||!result.region.stitchSegments.length,label:'局部修复 '+result.count+' 个异常针段 · 复检 '+result.remaining+' 个问题'}])
        tell('修复将裁切越界针段、分割过长针段并移除零长度针段。其余针段保留原坐标。');return
      }
      if(action==='samples'){
        const area=before?.areaMm2, rows=(p.craftLab?.trials||[]).filter(t=>t.geometry&&area>0&&Math.abs(Math.log(t.geometry.area/area))<.45)
        tell(rows.map(t=>t.name+' · '+t.status+' · '+t.geometry.area.toFixed(1)+' mm²').join('\n')||'暂无带相似面积快照的试绣档案。');return
      }
      if(action==='swatches'){
        const palette=[...new Set(objects.filter(v=>v.trace.sourceId===o.trace.sourceId).map(v=>v.fillColor))]
        tell('同一描摹素材的区域色板：'+palette.join('、'));return
      }
      if(action==='threads'){
        const threads=(p.threads||[]).filter(t=>/^#[0-9a-f]{6}$/i.test(t.hexColor))
        const hits=threads.map(t=>({t,d:hexDelta00(o.fillColor,t.hexColor)})).sort((a,b)=>a.d-b.d).slice(0,3)
        tell(hits.map(({t,d})=>[t.name,t.brand,t.code,'屏幕 ΔE00 '+d].filter(Boolean).join(' · ')).join('\n')||'当前工程没有带参考色的线材。');return
      }
      const base = { project: p, id: o.id };
      const nameTag=o.semanticLabel||o.name.match(/花瓣|叶片|枝干|羽毛|花蕊/)?.[0]||shapeHint(outer,o.fillColor)
      if(action==='tag'){
        const tag=text.trim().match(/(花瓣|叶片|枝干|羽毛|花蕊|未判定)$/)?.[1]
        if(!tag)throw Error('请选择支持的物象标签')
        propose([{...base,tag,label:'物象标签 '+nameTag+' → '+tag}]);tell('确认后仅更新该区域的物象标签');return
      }
      if (action === "trial") {
        if (!before) throw Error("请先生成本区域的针迹计划");
        const digest = await planHash(p, plans);
        propose([
          {
            ...base,
            trial: {
              id: crypto.randomUUID(),
              name: o.name + "试绣",
              region: o.name,
              regionId: o?.id,
              status: "待试绣",
              projectId: p.id,
              planHash: digest,geometry:{area:before.areaMm2,axis:angle,holes:holes.length},settings:{stitch:before.stitchType,spacing:before.spacingMm,direction:before.directionDeg},
              createdAt: new Date().toISOString(),
              note: "请记录线距、材料和局部照片。",
            },
            label: "新建待试绣任务",
          },
        ]);
        tell("将向当前工程追加一个待试绣任务");
        return;
      }
      if (action === "palette") {
        const family = Object.keys(colors).find((name) => text.includes(name));
        propose(
          colors[family].map((color) => ({
            ...base,
            color,
            label: o.fillColor + " → " + color,
          })),
        );
        tell("梨花季品牌色谱 · 仅修改所选区域，无实物线号");
        return;
      }
      const bounds = outer.reduce(
        (b, v) => [
          Math.min(b[0], v.x),
          Math.min(b[1], v.y),
          Math.max(b[2], v.x),
          Math.max(b[3], v.y),
        ],
        [Infinity, Infinity, -Infinity, -Infinity],
      );
      if (
        outer.length + holes.flat().length > 3000 ||
        Math.hypot(bounds[2] - bounds[0], bounds[3] - bounds[1]) > 350
      )
        throw Error("区域超出交互计算范围，请先在描摹中简化");
      const oldIssues = before
        ? diagnoseStitches(before.stitchSegments, o.id, outer, holes).issues
        : [];
      const variants = [
        ["简化", "straight", 2, 5, 1, angle],
        ["均衡", nameTag==="枝干"?"gun":"tao", 1.5, 4, 2, angle],
        ["细节", "tao", 1, 3, 3, (angle + 15) % 180],
      ];
      cite(relatedKnowledge(text.includes("花瓣")?"花瓣":nameTag));
      const choices = variants.map(
        ([label, type, spacing, length, batches, direction]) => {
          const { region, diagnosis } =
            text === "改为叶脉方向"
              ? leafPlan(p, o, angle, 15 + batches * 5, spacing, length,guide?.project===p&&guide.object===o?guide.points:undefined)
              : buildPlan(p, o, type, direction, spacing, length, batches);
          const errors = diagnosis.issues.filter((i) => i.severity === "error");
          return {
            ...base,
            region,
            blocked: !!errors.length || !region.stitchSegments.length,
            label:
              label +
              " · " +
              direction +
              "° · " +
              spacing +
              " mm · " +
              region.stitchSegments.length +
              " 针 · " +
              Math.round(diagnosis.stats.totalLengthMm) +
              " mm · " +
              errors.length +
              " 错误",
          };
        },
      );
      propose(choices);
      tell(
        "根据轮廓主轴生成的数字候选，原计划 " +
          (before?.stitchSegments.length || 0) +
          " 针 · 原计划诊断 " +
          oldIssues.length +
          " 条。" +
          (text === "改为叶脉方向" ? "叶脉方案从主轴向两侧分别铺针。" : ""),
      );
    } catch (e) {
      tell(e.message);
    }
  }
  function apply(c, accept = true) {
    if (
      !options.includes(c) ||
      c.blocked ||
      useProjectStore.getState().project !== c.project ||
      o?.id !== (c.mapping?c.anchor:c.id)
    ) {
      clear();
      tell("工程或作用对象已变化，请重新生成候选");
      return;
    }
    const audit = {
      ruleVersion: RULE_VERSION,
      at: new Date().toISOString(),
      regionId: o?.id,
      affected: c.mapping?.map(item=>item.id)||[c.id],decision: accept ? "采纳" : "拒绝",
      proposal: c.label,
    };
    if (!accept) {
      store.updateProject(
        (current) => ({
          ...current,
          assistantHistory: [...(current.assistantHistory || []), audit],
        }),
        "记录拒绝建议",
      );
      clear();
      tell("已记录拒绝意见");
      return;
    }
    store.updateProject(
      (previous) => {
        const current = {
          ...previous,
          assistantHistory: [...(previous.assistantHistory || []), audit],
        };
        if(c.mapping){
          const changes=new Map(c.mapping.map(item=>[item.id,item.to]))
          return {...current,layers:current.layers.map(l=>l.locked||!l.visible?l:{...l,objects:l.objects.map(obj=>changes.has(obj.id)?{...obj,fillColor:changes.get(obj.id)}:obj)})}
        }
        if(c.tag)return {...current,layers:current.layers.map(l=>({...l,objects:l.objects.map(obj=>obj.id===c.id?{...obj,semanticLabel:c.tag}:obj)}))};
        return c.trial
          ? {
              ...current,
              craftLab: {
                materials: [],
                reviews: [],
                ...current.craftLab,
                trials: [...(current.craftLab?.trials || []), c.trial],
              },
            }
          : c.color
            ? {
                ...current,
                layers: current.layers.map((l) => ({
                  ...l,
                  objects: l.objects.map((obj) =>
                    obj.id === c.id ? { ...obj, fillColor: c.color } : obj,
                  ),
                })),
              }
            : {
                ...current,
                stitchPlans: {
                  ...current.stitchPlans,
                  [c.id]: {
                    region: c.region,
                    signature: signature(current, o),
                  },
                },
              };
      },
      "小梨 · " + (c.mapping?"整图":o.name) + " · " + c.label,
    );
    clear();
    tell("已应用到 " + (c.mapping?"整图":o.name) + "，可从工具栏撤销");
  }
  return (
    <>
      <button onClick={() => show(!open)} aria-expanded={open}>
        小梨工艺助手
      </button>
      {open && (
        <aside className="craft-assistant" aria-label="小梨工艺助手">
          <header>
            <strong>小梨工艺助手</strong>
            <button onClick={() => show(false)}>收起</button>
          </header>
          <p>{p.name} · 本地规则与知识检索</p>
          <label>
            作用区域{" "}
            <select
              value={selected}
              onChange={(e) => {
                target(e.target.value);
                clear();
              }}
            >
              <option value="">选择区域</option>
              {objects.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          {o&&<label>物象标签 <select aria-label="建议物象标签" value={o.semanticLabel||""} onChange={e=>run("标注为"+e.target.value)}><option value="">选择或修正</option>{["花瓣","叶片","枝干","羽毛","花蕊","未判定"].map(v=><option key={v}>{v}</option>)}</select></label>}
          {o&&<Guide key={o.id} project={p} object={o} onChange={(angle,points)=>{setGuide(angle==null?null:{object:o,project:p,angle,points});clear()}}/>}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(q);
            }}
          >
            <label>
              工艺问题
              <input
                maxLength={240}
                value={q}
                onChange={(e) => {
                  ask(e.target.value);
                  clear();
                }}
              />
            </label>
            <button>分析</button>
          </form>
          <details>
            <summary>可用指令</summary>
            {examples.map((t) => (
              <button key={t} onClick={() => run(t)}>
                {t}
              </button>
            ))}
          </details>
          <Model
            cite={items=>{clear();cite(items);tell("本地模型检索回答 · 以下文字来自项目资料")}}
            question={q}
            examples={examples}
            suggest={(text) => {
              clear();
              ask(text);
            }}
          />
          <p role="status">{message}</p>
          {links.map((r) => (
            <article key={r.id}>
              <strong>{r.title}</strong>
              <p>{r.summary}</p><small>{r.expertReviewed?"有专业复核记录":"来源转述 · 未经专家复核"}</small>
              {r.sources.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="noreferrer">
                  {s.title}{" "}
                </a>
              ))}
            </article>
          ))}
          {options.map((c) => (
            <article key={c.label}>
              <p>
                {c.color && (
                  <span
                    aria-hidden="true"
                    style={{
                      background: c.color,
                      display: "inline-block",
                      width: 24,
                      height: 16,
                    }}
                  />
                )}{" "}
                {c.mapping?"整图":o?.name} · {c.label}
              </p>
              {c.mapping&&<ul>{c.mapping.map(v=><li key={v.id}>{v.name} · {v.from} → <span style={{borderBottom:"4px solid "+v.to}}>{v.to}</span></li>)}</ul>}
              <button
                disabled={c.blocked || p !== c.project || o?.id !== (c.mapping?c.anchor:c.id)}
                onClick={() => apply(c)}
              >
                确认应用
              </button>
              <button
                disabled={p !== c.project || o?.id !== (c.mapping?c.anchor:c.id)}
                onClick={() => apply(c, false)}
              >
                记录拒绝
              </button>
            </article>
          ))}
          <details>
            <summary>采纳与拒绝记录</summary>
            {(p.assistantHistory || [])
              .slice(-20)
              .reverse()
              .map((h, i) => (
                <p key={i}>
                  {h.at} · 规则 {h.ruleVersion||"未记录"} · {h.decision} · {h.proposal} {rules[h.ruleVersion]?.repair==="regenerate-region"?"（历史区域重算法）":""}
                </p>
              ))}
          </details>
        </aside>
      )}
    </>
  );
}
