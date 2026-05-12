/**
 * 核心数据类型定义
 */

/** 预设高亮颜色 */
export const HIGHLIGHT_COLORS = {
  yellow: { label: "黄色·重点", value: "#fff176", border: "#f9a825" },
  green:  { label: "绿色·理解", value: "#a5d6a7", border: "#2e7d32" },
  blue:   { label: "蓝色·定义", value: "#90caf9", border: "#1565c0" },
  red:    { label: "红色·质疑", value: "#ef9a9a", border: "#c62828" },
  purple: { label: "紫色·引用", value: "#ce93d8", border: "#6a1b9a" },
  orange: { label: "橙色·待查", value: "#ffcc80", border: "#ef6c00" },
  pink:   { label: "粉色·灵感", value: "#f8bbd0", border: "#ad1457" },
  gray:   { label: "灰色·次要", value: "#cfd8dc", border: "#455a64" },
} as const;

export type HighlightColorKey = keyof typeof HIGHLIGHT_COLORS;

/** 矩形坐标（PDF 页面坐标系，归一化百分比 0-1） */
export interface NormalizedRect {
  page: number;   // 页码，从 1 开始
  x: number;      // 左上 x (0-1)
  y: number;      // 左上 y (0-1)
  w: number;      // 宽 (0-1)
  h: number;      // 高 (0-1)
}

/** 一条批注 */
export interface Annotation {
  id: string;
  pdfPath: string;              // 相对 vault 的 PDF 路径
  color: HighlightColorKey;     // 颜色
  rects: NormalizedRect[];      // 高亮矩形（一条批注可能跨多行）
  text: string;                 // 选中的原文
  page: number;                 // 首个矩形所在页

  // 卡片
  hasCard: boolean;
  cardOffset?: { dx: number; dy: number }; // 卡片相对高亮的偏移
  comment?: string;             // 批注内容（Markdown）
  tags?: string[];

  createdAt: number;
  updatedAt: number;
}

/** 每个 PDF 对应一份存储 */
export interface PdfAnnotationFile {
  pdfPath: string;
  annotations: Annotation[];
  version: number;
}

/** 插件设置 */
export interface PluginSettings {
  defaultColor: HighlightColorKey;
  oneClickHighlight: boolean;   // 选中文字自动高亮
  showCardsByDefault: boolean;  // 默认展开卡片
  cardWidth: number;            // 卡片宽度 px
  storageMode: "sidecar" | "vault-folder";
  sidecarFolder: string;        // vault-folder 模式下的目录
}

export const DEFAULT_SETTINGS: PluginSettings = {
  defaultColor: "yellow",
  oneClickHighlight: true,
  showCardsByDefault: true,
  cardWidth: 240,
  storageMode: "sidecar",
  sidecarFolder: ".pdf-annotations",
};
