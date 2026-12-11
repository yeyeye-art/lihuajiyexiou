import type { ReactNode } from "react";
import "./studio.css";

const modes = [
  ["workbench", "工作台", "编辑", "m4 20 5-1L20 8l-4-4L5 15l-1 5Zm9-13 4 4"],
  [
    "tracing",
    "智能描摹",
    "描摹",
    "M4 17C7 17 5 6 12 6s5 11 8 11M2 15h4v4H2zm16 0h4v4h-4z",
  ],
  [
    "stitch",
    "工艺设计",
    "针法",
    "m3 21 5-8L18 3c2-2 5 1 3 3L10 17l-7 4Zm13-14 2-2",
  ],
  [
    "simulation",
    "丝线仿真",
    "仿真",
    "m12 2 9 5v10l-9 5-9-5V7l9-5Zm-9 5 9 5 9-5m-9 5v10",
  ],
  [
    "craft-lab",
    "工艺实验室",
    "实验",
    "M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M7 15h10",
  ],
  [
    "creative",
    "文创设计",
    "文创",
    "M3 8h18v13H3zM2 5h20v3H2zm10 0v16m0-16C6-3 4 5 9 5m3 0c6-8 8 0 3 0",
  ],
  ["assets", "数字资产", "资产", "M3 5h7l2 3h9v12H3zM7 12h10m-10 4h7"],
] as const;
export type WorkMode = (typeof modes)[number][0];

export function Studio({
  mode,
  navigate,
  name,
  assistant,
  actions,
  status,
  children,
}: {
  mode: WorkMode;
  navigate: (mode: WorkMode) => void;
  name: string;
  assistant: ReactNode;
  actions: ReactNode;
  status: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="studio">
      <a
        className="studio-skip"
        href="#studio-content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("studio-content")?.focus();
        }}
      >
        跳到工作区
      </a>
      <header className="studio-head">
        <div className="studio-brand">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            {[0, 72, 144, 216, 288].map((angle) => (
              <ellipse
                key={angle}
                cx="16"
                cy="8.5"
                rx="4.3"
                ry="6.2"
                transform={`rotate(${angle} 16 16)`}
              />
            ))}
            <circle cx="16" cy="16" r="2" />
          </svg>
          <strong>梨花季</strong>
          <span>译绣工坊</span>
        </div>
        <span className="studio-name" title={name}>
          {name}
        </span>
        {assistant}
      </header>
      <nav className="studio-rail" aria-label="工作模式">
        {modes.map(([key, label, short, path]) => (
          <button
            key={key}
            title={label}
            aria-label={label}
            aria-current={mode === key ? "page" : undefined}
            onClick={() => navigate(key)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={path} />
            </svg>
            {short}
          </button>
        ))}
      </nav>
      <div className="studio-tools">
        <h1>{modes.find((item) => item[0] === mode)?.[1]}</h1>
        {actions}
      </div>
      <div
        id="studio-content"
        tabIndex={-1}
        role="region"
        aria-label="当前工作区"
      >
        {children}
      </div>
      <footer className="studio-status">{status}</footer>
    </div>
  );
}
