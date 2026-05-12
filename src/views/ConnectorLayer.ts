import { Annotation, HIGHLIGHT_COLORS } from "../types";

/**
 * 使用一个覆盖整个视图的 SVG 绘制从高亮到侧边卡片的连接线。
 * 每次 redraw 时根据 DOM 的真实位置（卡片的 getBoundingClientRect）重新生成路径。
 */
export class ConnectorLayer {
  private svg: SVGSVGElement;

  constructor(private parent: HTMLElement) {
    const ns = "http://www.w3.org/2000/svg";
    this.svg = document.createElementNS(ns, "svg");
    this.svg.setAttribute("class", "pa-connectors");
    parent.appendChild(this.svg);
  }

  render(
    annotations: Annotation[],
    pageRects: Map<
      number,
      { left: number; top: number; width: number; height: number }
    >,
    sideBar: HTMLElement,
  ): void {
    const ns = "http://www.w3.org/2000/svg";
    this.svg.innerHTML = "";

    const container = this.parent.getBoundingClientRect();
    const containerRoot = this.parent.parentElement?.parentElement;
    // overlay 是 pdfContainer 内的绝对定位元素，宽度 = pdf 容器宽度
    const width = this.parent.clientWidth;
    const height = this.parent.clientHeight;
    this.svg.setAttribute("width", `${width}`);
    this.svg.setAttribute("height", `${height}`);
    this.svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

    const sideRect = sideBar.getBoundingClientRect();

    for (const ann of annotations) {
      if (!ann.hasCard) continue;
      const rect = ann.rects[0];
      if (!rect) continue;
      const pr = pageRects.get(rect.page);
      if (!pr) continue;

      // 高亮端点（右边中心）
      const x1 = pr.left + (rect.x + rect.w) * pr.width;
      const y1 = pr.top + (rect.y + rect.h / 2) * pr.height;

      // 卡片端点：从卡片 DOM 取位置
      const cardEl = sideBar.querySelector<HTMLElement>(
        `.pa-card[data-id="${ann.id}"]`,
      );
      if (!cardEl) continue;
      const cardRect = cardEl.getBoundingClientRect();

      // 连线终点（卡片左侧中部），转换到 overlay 坐标系
      const x2 = cardRect.left - container.left;
      const y2 = cardRect.top + cardRect.height / 2 - container.top;

      const color =
        HIGHLIGHT_COLORS[ann.color]?.border ?? HIGHLIGHT_COLORS.yellow.border;

      // 贝塞尔曲线
      const midX = (x1 + x2) / 2;
      const d = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;

      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", d);
      path.setAttribute("stroke", color);
      path.setAttribute("stroke-width", "1.5");
      path.setAttribute("fill", "none");
      path.setAttribute("stroke-dasharray", "4 3");
      path.setAttribute("opacity", "0.7");
      this.svg.appendChild(path);

      // 端点小圆
      const dot1 = document.createElementNS(ns, "circle");
      dot1.setAttribute("cx", String(x1));
      dot1.setAttribute("cy", String(y1));
      dot1.setAttribute("r", "3");
      dot1.setAttribute("fill", color);
      this.svg.appendChild(dot1);

      const dot2 = document.createElementNS(ns, "circle");
      dot2.setAttribute("cx", String(x2));
      dot2.setAttribute("cy", String(y2));
      dot2.setAttribute("r", "3");
      dot2.setAttribute("fill", color);
      this.svg.appendChild(dot2);
    }
  }
}
