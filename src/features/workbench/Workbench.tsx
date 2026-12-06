import { useEffect, useReducer, useState } from 'react';
import Editor from './Editor';
import type { EmbroideryProject } from './embroidery/types';
import { createLihuaDemo } from './utils/demoProject';
import {
  createBlankProject,
  importProject,
  exportProject,
} from './utils/projectIO';
import { validProject } from './utils/validate';
import { draft, save } from './draft';

type State = {
  current?: EmbroideryProject;
  past: EmbroideryProject[];
  future: EmbroideryProject[];
};
type Action =
  | { type: 'open' | 'edit'; project: EmbroideryProject }
  | { type: 'undo' | 'redo' };
function reduce(s: State, a: Action): State {
  if (a.type === 'open') return { current: a.project, past: [], future: [] };
  if (!s.current) return s;
  if (a.type === 'edit')
    return {
      current: a.project,
      past: [...s.past, s.current].slice(-50),
      future: [],
    };
  if (a.type === 'undo' && s.past.length)
    return {
      current: s.past[s.past.length - 1],
      past: s.past.slice(0, -1),
      future: [s.current, ...s.future],
    };
  if (a.type === 'redo' && s.future.length)
    return {
      current: s.future[0],
      past: [...s.past, s.current],
      future: s.future.slice(1),
    };
  return s;
}
export default function Workbench() {
  const [s, dispatch] = useReducer(reduce, { past: [], future: [] });
  const [saved, setSaved] = useState<{
      project: EmbroideryProject;
      message: string;
    }>(),
    [notice, say] = useState('');
  const [persist, setPersist] = useState(true);
  useEffect(() => {
    let active = true;
    draft()
      .then((p) => {
        if (p && !validProject(p)) throw Error('草稿格式无法读取');
        if (active) dispatch({ type: 'open', project: p || createLihuaDemo() });
      })
      .catch(() => {
        if (active) {
          setPersist(false);
          dispatch({ type: 'open', project: createLihuaDemo() });
        }
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!s.current || !persist) return;
    let active = true;
    const project = s.current;
    setSaved(undefined);
    save(project)
      .then(() => {
        if (active) setSaved({ project, message: '已保存到本机' });
      })
      .catch(() => {
        if (active) setSaved({ project, message: '保存失败，请导出工程' });
      });
    return () => {
      active = false;
    };
  }, [s.current, persist]);
  return (
    <section>
      <h2>专业译绣工作台</h2>
      <div className="lh-tools">
        <button
          disabled={!s.current}
          onClick={() => {
            const name = prompt('新建工程名称');
            if (name?.trim())
              dispatch({
                type: 'open',
                project: createBlankProject(name.trim()),
              });
          }}
        >
          新建工程
        </button>
        <button
          disabled={!s.current}
          onClick={() => s.current && exportProject(s.current)}
        >
          导出工程
        </button>
        <label>
          打开工程
          <input
            disabled={!s.current}
            type="file"
            accept=".lhdesign,application/json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                dispatch({ type: 'open', project: await importProject(f) });
                say('');
              } catch (err) {
                say((err as Error).message);
              }
            }}
          />
        </label>
        <button
          disabled={!s.past.length}
          onClick={() => dispatch({ type: 'undo' })}
        >
          撤销
        </button>
        <button
          disabled={!s.future.length}
          onClick={() => dispatch({ type: 'redo' })}
        >
          重做
        </button>
        <span role="status">
          {s.current?.name} ·{' '}
          {!persist
            ? '草稿读取失败，请使用工程文件保存'
            : !s.current
              ? '读取草稿…'
              : saved?.project === s.current
                ? saved.message
                : '正在保存'}{' '}
          {notice}
        </span>
      </div>
      {s.current && (
        <Editor
          key={s.current.id}
          project={s.current}
          change={(project) => dispatch({ type: 'edit', project })}
        />
      )}
    </section>
  );
}
