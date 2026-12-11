import Library from "./library/Library";
import Product from "./product/Product";
import Assistant from "./xiaoli/Assistant";
/**
 * 梨花季·专业译绣工坊 —— 主应用
 * 第一阶段: 工程数据结构 + 三栏式工作台 + 图层 + 撤销重做 + 自动保存
 */
import { useEffect, useCallback } from "react";
import { useProjectStore } from "./store/projectStore";
import {
  createBlankProject,
  exportProject,
  importProject,
} from "./pro-editor/utils/projectIO";
import { createLihuaDemo } from "./pro-editor/utils/demoProject";
import { autoSave, loadLatest } from "./db/database";
import Editor from "./pro-editor/Editor";

import StitchWorkspace from "./workbench/stitch-design/StitchWorkspace";
import { visiblePlans } from "./rendering/adapter/projectPlans";
import { SimulationWorkspace } from "./workbench/simulation/SimulationWorkspace";
import CraftLabWorkspace from "./craft-lab/v5/CraftLab";
import { Studio, type WorkMode } from "./Studio";
import { useState } from "react";

export default function App() {
  const [mode, setMode] = useState<WorkMode>("workbench");
  const {
    project,
    setProject,
    updateProject,
    undo,
    redo,
    canUndo,
    canRedo,
    selectedObjectIds,
    isDirty,
  } = useProjectStore();

  const [saveError, setSaveError] = useState("");
  const [canSave, setCanSave] = useState(true);
  useEffect(() => {
    let active = true;
    loadLatest()
      .then((draft) => {
        if (!active) return;
        setProject(draft || createLihuaDemo());
        if (!draft) useProjectStore.setState({ isDirty: true });
      })
      .catch(() => {
        if (!active) return;
        setCanSave(false);
        setSaveError("草稿读取失败，请导出工程");
        setProject(createLihuaDemo());
      });
    return () => {
      active = false;
    };
  }, [setProject]);
  // 自动保存（防抖 2 秒）
  useEffect(() => {
    if (!project || !isDirty || !canSave) return;
    const timer = setTimeout(() => {
      autoSave({ ...project, updatedAt: Date.now() })
        .then(() => {
          if (useProjectStore.getState().project === project) {
            useProjectStore.setState({ isDirty: false });
            setSaveError("");
          }
        })
        .catch(() => {
          if (useProjectStore.getState().project === project)
            setSaveError("保存失败，请导出工程");
        });
    }, 2000);
    return () => clearTimeout(timer);
  }, [project, isDirty, canSave]);

  const handleNew = useCallback(() => {
    const name = prompt("工程名称:", "梨花绣稿");
    if (!name) return;
    setProject(createBlankProject(name));
    useProjectStore.setState({ isDirty: true });
  }, []);

  const handleExport = useCallback(() => {
    if (!project) return;
    exportProject({ ...project, updatedAt: Date.now() });
  }, [project]);

  const handleImport = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const p = await importProject(file);
        setProject(p);
        useProjectStore.setState({ isDirty: true });
      } catch (err) {
        alert("导入失败: " + (err as Error).message);
      }
      e.target.value = "";
    },
    [],
  );

  return (
    <Studio
      mode={mode}
      navigate={setMode}
      name={project?.name ?? "未打开工程"}
      assistant={<Assistant key={project?.id} navigate={setMode} mode={mode} />}
      actions={
        <>
          <button onClick={handleNew}>新建</button>
          <label className="studio-import">
            导入
            <input
              type="file"
              accept=".lhdesign,application/json"
              onChange={handleImport}
            />
          </label>
          <button onClick={handleExport} disabled={!project}>
            导出
          </button>
          <button onClick={undo} disabled={!canUndo()}>
            撤销
          </button>
          <button onClick={redo} disabled={!canRedo()}>
            重做
          </button>
        </>
      }
      status={
        <>
          <span>已选 {selectedObjectIds.length} 个对象</span>
          <span>{project?.layers.length ?? 0} 个图层</span>
          <span aria-live="polite" data-error={!!saveError}>
            {saveError ||
              (!project
                ? "正在读取工程"
                : isDirty
                  ? "等待保存"
                  : "已保存到本机")}
          </span>
        </>
      }
    >
      {/* 主区域 */}
      {(mode === "workbench" || mode === "tracing") && project && (
        <Editor
          key={project.id}
          startTrace={mode === "tracing"}
          onTraceChange={(open) => setMode(open ? "tracing" : "workbench")}
          project={project}
          change={(next) => updateProject(() => next)}
        />
      )}
      {mode === "stitch" && (
        <div className="main-area" style={{ background: "#f9f8f5" }}>
          <StitchWorkspace />
        </div>
      )}
      {mode === "simulation" && (
        <div
          className="main-area"
          style={{ background: "#f9f8f5", padding: 0 }}
        >
          <SimulationWorkspace regions={visiblePlans(project)} />
        </div>
      )}
      {mode === "craft-lab" && (
        <div
          className="main-area"
          style={{ background: "#f9f8f5", padding: 0 }}
        >
          {project && (
            <CraftLabWorkspace
              key={project.id}
              project={project}
              regions={visiblePlans(project)}
              change={(fn) =>
                updateProject(
                  (p) => ({
                    ...p,
                    craftLab: fn(
                      (("craftLab" in p ? p.craftLab : undefined) as Parameters<
                        typeof fn
                      >[0]) ?? { materials: [], trials: [], reviews: [] },
                    ),
                  }),
                  "更新工艺档案",
                )
              }
              restore={async (file) => {
                const next = await importProject(file);
                setProject(next);
                useProjectStore.setState({ isDirty: true });
              }}
            />
          )}
        </div>
      )}
      {mode === "creative" && <Product />}
      {mode === "assets" && <Library />}
    </Studio>
  );
}
