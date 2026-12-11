import {search} from "./engine";
import { useEffect, useRef, useState } from "react";
export default function Model({ question, examples, suggest, cite }) {
  const [status, say] = useState(""),
    [ready, setReady] = useState(false),
    [busy, wait] = useState(false);
  const session = useRef(null),
    generation = useRef(0);
  function stop() {
    generation.current++;
    session.current?.dispose();
    session.current = null;
    setReady(false);
    wait(false);
    say("已切换为本地规则");
  }
  useEffect(
    () => () => {
      generation.current++;
      session.current?.dispose();
    },
    [],
  );
  async function execute(action) {
    const token = ++generation.current;
    try {
      wait(true);
      if (action === "load") {
        if (!navigator.gpu || !(await navigator.gpu.requestAdapter()))
          throw Error("本机无法启用 WebGPU");
        const { LocalModel } = await import("./local-model");
        if (token !== generation.current) return;
        session.current = new LocalModel();
        await session.current.load((s) => {
          if (token === generation.current) say(s);
        });
        if (token === generation.current) {
          setReady(true);
          say("本地模型就绪");
        }
      } else if (action === "clear") {
        const { clearModelCache } = await import("./local-model");
        await clearModelCache();
        say("已清理模型缓存");
      } else if(action==="evidence"){
        const hits=search(question)
        if(!hits.length){say("没有可引用的本地记录");return}
        const ids=hits.map(r=>r.id)
        const output=await session.current.answer([{role:"system",content:"根据给定资料选择最能回答问题的来源 ID。只输出结构化 command。资料不足返回空字符串。"}, {role:"user",content:JSON.stringify({question:question.slice(0,240),sources:hits.map(r=>({id:r.id,summary:r.summary.slice(0,240)}))})}],new AbortController().signal,ids)
        if(token!==generation.current)return
        const record=hits.find(r=>r.id===JSON.parse(output).command)
        if(!record){say("模型未找到足够依据");return}
        cite([record]);say("已按所选来源显示回答")
      } else {
        const answer = await session.current.answer(
          [
            {
              role: "system",
              content:
                '只返回 JSON 对象 {"command":"..."}。从此列表选择一条最匹配的指令，不匹配返回空字符串：' +
                examples.join("；"),
            },
            { role: "user", content: question.slice(0, 240) },
          ],
          new AbortController().signal,examples,
        );
        if (token !== generation.current) return;
        const command = JSON.parse(answer).command;
        if (!examples.includes(command)) throw Error("未识别受支持的指令");
        suggest(command);
        say("已填入建议指令，请检查后点击分析");
      }
    } catch (e) {
      if (token === generation.current) {
        stop();
        say(e.message + "。本地规则可继续使用。");
      }
    } finally {
      if (token === generation.current) wait(false);
    }
  }
  return (
    <details>
      <summary>可选本机语言模型</summary>
      <p>主动启用后下载 Qwen2.5 0.5B 模型。模型仅协助将问题转换为候选指令。</p>
      <button disabled={ready || busy} onClick={() => execute("load")}>
        下载并启用
      </button>
      <button
        disabled={!ready || busy || !question.trim()}
        onClick={() => execute("ask")}
      >
        解释我的指令
      </button>
      <button disabled={!ready||busy||!question.trim()} onClick={()=>execute("evidence")}>按资料回答</button>
      <button onClick={stop}>停止</button>
      <button disabled={ready || busy} onClick={() => execute("clear")}>
        清理缓存
      </button>
      <p>{status}</p>
    </details>
  );
}


