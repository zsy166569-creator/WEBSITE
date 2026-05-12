import { Annotation, HIGHLIGHT_COLORS, HighlightColorKey } from "../types";

interface HighlightLayerOptions {
  getColors: () => typeof HIGHLIGHT_COLORS;
  onClick: (id: string, evt: MouseEvent) => void;
}

/**
 * 在 overlay 上绘制所有高亮矩形（彩色半透明方块）。
 * 给每个矩形绑定点击事件以便切换卡片、改色等。
 */
export class HighlightLayer {
  private container: HTMLElement;
  private root: HTMLElement;

  constructor(parent: HTMLElement, private opts: HighlightLayerOptions) {
    this.container = parent;
    this.root = parent.createDiv({ cls: "pa-highlights" });
  }

  render(
    annotations: Annotation[],
    pageRects: Map<
      number,
      { left: number; top: number; width: number; height: number }
    >,
  ): void {
    this.root.empty();
    const colors = this.opts.getColors();

    for (const ann of annotations) {
      const color = colors[ann.color as HighlightColorKey] ?? colors.yellow;
      for (const r of ann.rects) {
        const pr = pageRects.get(r.page);
        if (!pr) continue;
        const el = this.root.createDiv({ cls: "pa-hl" });
        el.dataset.id = ann.id;
        el.style.left = `${pr.left + r.x * pr.width}px`;
        el.style.top = `${pr.top + r.y * pr.height}px`;
        el.style.width = `${r.w * pr.width}px`;
        el.style.height = `${r.h * pr.height}px`;
        el.style.backgroundColor = color.value + "80"; // 半透明
        el.style.borderBottom = `2px solid ${color.border}`;
        if (ann.hasCard) el.addClass("pa-has-card");

        el.addEventListener("click", (e) => {
          e.stopPropagation();
          this.opts.onClick(ann.id, e);
        });
        el.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.opts.onClick(ann.id, e);
        });
      }
    }
  }
}
