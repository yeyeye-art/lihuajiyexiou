/**
 * 梨花季·专业译绣工坊 —— 统一刺绣工程数据结构
 * 版本: 1.0.0
 * 说明: 前后端、编辑器与未来针迹引擎共享的核心类型定义
 */

// ============ 基础类型 ============
export interface Point {
  x: number;
  y: number;
}

export type StitchDirection = 'horizontal' | 'vertical' | 'diagonal' | 'radial' | 'follow';

export type StitchType =
  | 'satin' // 平针绣
  | 'outline' // 包边绣
  | 'fill' // 填充绣
  | 'running' // 长短针
  | 'seed' // 打籽绣
  | 'unknown';

// ============ 图层 ============
export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0~1
  order: number; // 图层顺序
  objects: DesignObject[];
  createdAt: number;
}

// ============ 设计对象 ============
export interface DesignObject {
  id: string;
  type: 'path' | 'shape' | 'image' | 'text';
  name: string;
  // 几何数据
  points?: Point[]; // path 类型的顶点
  pathData?: string;
  reference?: { src: string; width: number; height: number };
  mask?: import('../tracing/mask').MaskSettings;
  sourceImage?: { src: string; width: number; height: number };
  preprocess?: import('../tracing/preprocess').PreprocessParams;
  trace?: {
    sourceId: string;
    regionId: number;
    area: number;
    holes: number;
    neighbors: number[];
    opacity: number;
  };
  pivot?: Point;
  closed?: boolean; // 是否闭合
  // 变换
  transform: {
    x: number;
    y: number;
    scaleX: number;
    scaleY: number;
    rotation: number;
  };
  // 刺绣属性
  stitch: {
    type: StitchType;
    direction: StitchDirection;
    density: number; // 针距 (mm)
    threadId: string; // 引用丝线ID
    layerHeight: number; // 绣层高度
  };
  // 渲染属性
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
}

// ============ 丝线系统 ============
export interface Thread {
  id: string;
  name: string; // 例如 "花线-611"
  brand: string; // 例如 "红梅"
  code: string; // 色号
  hexColor: string;
  category: 'floss' | 'twist' | 'metallic' | 'other';
}

// ============ 布面配置 ============
export interface Fabric {
  id: string;
  name: string;
  width: number; // mm
  height: number; // mm
  weave: 'silk' | 'cotton' | 'linen' | 'other';
  threadCount: number; // 密度（根/cm）
  color: string;
}

// ============ 工程文件 ============
export interface EmbroideryProject {
  id: string;
  version: string; // 数据版本，用于兼容性判断
  name: string;
  createdAt: number;
  updatedAt: number;
  thumbnail?: string; // base64 缩略图
  fabric: Fabric;
  threads: Thread[];
  layers: Layer[];
  settings: {
    canvasWidth: number; // 画布宽度（像素）
    canvasHeight: number;
    gridSize: number;
    snapToGrid: boolean;
    units: 'mm' | 'px';
  };
}

// ============ 历史记录（撤销重做） ============
export interface HistoryState {
  project: EmbroideryProject;
  timestamp: number;
  label: string; // 操作描述
}

// ============ 验证结果 ============
export interface ValidationIssue {
  level: 'warning' | 'error';
  code: string;
  message: string;
  objectId?: string;
  layerId?: string;
}

export interface ValidationReport {
  issues: ValidationIssue[];
  summary: {
    errors: number;
    warnings: number;
  };
}
