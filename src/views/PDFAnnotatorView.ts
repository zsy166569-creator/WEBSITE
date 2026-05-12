import {
  FileView,
  TFile,
  WorkspaceLeaf,
  Notice,
  Menu,
} from "obsidian";
import {
  Annotation,
  HIGHLIGHT_COLORS,
  HighlightColorKey,
  NormalizedRect,
  PluginSettings,
} from "../types";
import { AnnotationStore } from "../storage/AnnotationStore";
import { HighlightLayer } from "./HighlightLayer";
import { CardLayer } from "./CardLayer";
import { ConnectorLayer } from "./ConnectorLayer";
import { ColorPicker } from "../components/ColorPicker";
import { nanoId } from "../utils/id";

export const VIEW_TYPE_PDF_ANNOTATOR = "pdf-annotator-plus-view";

/**
 * 自定义 PDF 视图。
 *
 * 说明：Obsidian 内置 PDF 视图基于 PDF.js，可以直接取它的 viewer iframe。
 * 这里我们用一个简化的实现：直接在视图里 new 一个 pdfjsViewer.PDFSingleViewer，
 * 借助 Obsidian 自带打包好的 pdf.js。
 *
 * 为了最大兼容性，我们采用"覆盖层"策略：
 *   - 使用 <iframe> 加载 Obsidian 自带 PDF 渲染，或自己用 pdfjs-dist；
 *   - 在 iframe 上方叠加一层绝对定位的 div，用作高亮/卡片/连线层；
 *   - 捕获 selection 事件时，把 client 坐标换算为 PDF 页面归一化坐标。
 *
 * 第一版：使用 embed + pdfjs CDN（简单可跑），后续可替换为 bundled pdf.js。
 */
export class PDFAnnotatorView extends FileView {
  private settings: PluginSettings;
  private store: AnnotationStore;

  private pdfContainer!: HTMLElement;
  private pageContainer!: HTMLElement;  // PDF 页面的容器
  private overlay!: HTMLElement;         // 覆盖层
  private sideBar!: HTMLElement;         // 卡片侧栏
  private toolbar!: HTMLElement;

  private highlightLayer!: HighlightLayer;
  private cardLayer!: CardLayer;
  private connectorLayer!: ConnectorLayer;

  private currentColor: HighlightColorKey;
  private annotations: Annotation[] = [];
  private pdfDoc: any = null;   // pdfjs PDFDocumentProxy
  private pageCanvases = new Map<number, HTMLElement>(); // pageNum -> page wrapper

  constructor(
    leaf: WorkspaceLeaf,
    settings: PluginSettings,
    store: AnnotationStore,
  ) {
    super(leaf);
    this.settings = settings;
    this.store = store;
    this.currentColor = settings.defaultColor;
  }

  getViewType(): string {
    return VIEW_TYPE_PDF_ANNOTATOR;
  }

  getDisplayText(): string {
    return this.file?.name ?? "PDF Annotator";
  }

  getIcon(): string {
    return "highlighter";
  }

  canAcceptExtension(ext: string): boolean {
    return ext === "pdf";
  }

  async onLoadFile(file: TFile): Promise<void> {
    this.build();
    await this.loadPdf(file);
    await this.loadAnnotations(file);
  }

  async onUnloadFile(_file: TFile): Promise<void> {
    await this.store.flush();
    this.contentEl.empty();
    this.pageCanvases.clear();
  }

  /** 构建 DOM 结构 */
  private build(): void {
    const root = this.contentEl;
    root.empty();
    root.addClass("pdf-annotator-plus-root");

    // 工具栏
    this.toolbar = root.createDiv({ cls: "pa-toolbar" });
    const picker = new ColorPicker(
      this.toolbar,
      this.currentColor,
      (c) => (this.currentColor = c),
    );
    picker.render();

    const oneClickBtn = this.toolbar.createEl("button", {
      cls: "pa-btn",
      text: this.settings.oneClickHighlight ? "✓ 一键高亮" : "一键高亮",
    });
    oneClickBtn.onclick = () => {
      this.settings.oneClickHighlight = !this.settings.oneClickHighlight;
      oneClickBtn.textContent = this.settings.oneClickHighlight
        ? "✓ 一键高亮"
        : "一键高亮";
      new Notice(
        `一键高亮：${this.settings.oneClickHighlight ? "开" : "关"}`,
      );
    };

    const regionBtn = this.toolbar.createEl("button", {
      cls: "pa-btn",
      text: "◻ 区域框选",
    });
    regionBtn.onclick = () => this.startRegionSelect();

    const toggleCardsBtn = this.toolbar.createEl("button", {
      cls: "pa-btn",
      text: "💬 卡片",
    });
    toggleCardsBtn.onclick = () => this.sideBar.toggleClass("pa-hidden", !this.sideBar.hasClass("pa-hidden"));

    // 主内容区
    const main = root.createDiv({ cls: "pa-main" });
    this.pdfContainer = main.createDiv({ cls: "pa-pdf-container" });
    this.pageContainer = this.pdfContainer.createDiv({ cls: "pa-pages" });
    this.overlay = this.pdfContainer.createDiv({ cls: "pa-overlay" });
    this.sideBar = main.createDiv({ cls: "pa-sidebar" });
    this.sideBar.style.width = `${this.settings.cardWidth + 40}px`;

    // 初始化图层
    this.highlightLayer = new HighlightLayer(this.overlay, {
      getColors: () => HIGHLIGHT_COLORS,
      onClick: (id, evt) => this.onHighlightClick(id, evt),
    });
    this.cardLayer = new CardLayer(this.sideBar, {
      cardWidth: this.settings.cardWidth,
      onChange: (ann) => this.store.upsert(ann.pdfPath, ann),
      onDelete: (ann) => this.deleteAnnotation(ann),
    });
    this.connectorLayer = new ConnectorLayer(this.overlay);

    // 文本选择监听
    this.pdfContainer.addEventListener("mouseup", () =>
      window.setTimeout(() => this.handleSelection(), 10),
    );

    // 滚动时重绘图层
    this.pdfContainer.addEventListener("scroll", () => this.redrawAll(), {
      passive: true,
    });
    window.addEventListener("resize", this.redrawAllBound);
  }

  private redrawAllBound = () => this.redrawAll();

  /** 加载 PDF 文件 */
  private async loadPdf(file: TFile): Promise<void> {
    const arr = await this.app.vault.readBinary(file);

    // 动态加载 pdfjs（Obsidian 内置暴露在 window.pdfjsLib）
    const pdfjsLib: any =
      (window as any).pdfjsLib ?? (await this.loadPdfJs());

    try {
      this.pdfDoc = await pdfjsLib.getDocument({ data: arr }).promise;
    } catch (e) {
      new Notice("PDF 加载失败");
      console.error(e);
      return;
    }

    this.pageContainer.empty();
    this.pageCanvases.clear();

    const scale = 1.4;
    for (let p = 1; p <= this.pdfDoc.numPages; p++) {
      const page = await this.pdfDoc.getPage(p);
      const viewport = page.getViewport({ scale });

      const pageWrap = this.pageContainer.createDiv({ cls: "pa-page" });
      pageWrap.dataset.page = String(p);
      pageWrap.style.width = `${viewport.width}px`;
      pageWrap.style.height = `${viewport.height}px`;

      const canvas = pageWrap.createEl("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;

      const textLayer = pageWrap.createDiv({ cls: "pa-textlayer" });
      textLayer.style.width = `${viewport.width}px`;
      textLayer.style.height = `${viewport.height}px`;

      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      await page.render({ canvasContext: ctx, viewport }).promise;

      // 渲染文本层（用于选择）
      const textContent = await page.getTextContent();
      pdfjsLib.renderTextLayer({
        textContentSource: textContent,
        container: textLayer,
        viewport,
        textDivs: [],
      });

      this.pageCanvases.set(p, pageWrap);
    }

    this.redrawAll();
  }

  /** 懒加载 pdfjs-dist（CDN），在 Obsidian 没有暴露 pdfjsLib 时使用 */
  private async loadPdfJs(): Promise<any> {
    const w = window as any;
    if (w.pdfjsLib) return w.pdfjsLib;
    await new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js";
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("failed to load pdfjs"));
      document.head.appendChild(s);
    });
    w.pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
    return w.pdfjsLib;
  }

  private async loadAnnotations(file: TFile): Promise<void> {
    const data = await this.store.load(file.path);
    this.annotations = data.annotations;
    this.redrawAll();
    this.cardLayer.setAll(this.annotations);
  }

  /** 处理文本选择 → 创建高亮 */
  private handleSelection(): void {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const text = sel.toString().trim();
    if (!text) return;

    const range = sel.getRangeAt(0);
    // 找到该 selection 跨越的页
    const pageEl = this.findEnclosingPage(range.startContainer);
    if (!pageEl) return;
    const page = Number(pageEl.dataset.page);
    const pageRect = pageEl.getBoundingClientRect();

    const clientRects = Array.from(range.getClientRects()).filter(
      (r) => r.width > 0 && r.height > 0,
    );
    if (!clientRects.length) return;

    const rects: NormalizedRect[] = clientRects.map((r) => ({
      page,
      x: (r.left - pageRect.left) / pageRect.width,
      y: (r.top - pageRect.top) / pageRect.height,
      w: r.width / pageRect.width,
      h: r.height / pageRect.height,
    }));

    if (this.settings.oneClickHighlight) {
      this.createAnnotation(text, rects, page);
      sel.removeAllRanges();
    } else {
      // 显示一个迷你悬浮菜单让用户选颜色
      this.showQuickMenu(clientRects[0], () => {
        this.createAnnotation(text, rects, page);
        sel.removeAllRanges();
      });
    }
  }

  private showQuickMenu(clientRect: DOMRect, onConfirm: () => void): void {
    const menu = new Menu();
    (Object.keys(HIGHLIGHT_COLORS) as HighlightColorKey[]).forEach((k) => {
      menu.addItem((i) =>
        i
          .setTitle(HIGHLIGHT_COLORS[k].label)
          .setIcon("highlighter")
          .onClick(() => {
            this.currentColor = k;
            onConfirm();
          }),
      );
    });
    menu.showAtPosition({ x: clientRect.right, y: clientRect.bottom });
  }

  private findEnclosingPage(node: Node): HTMLElement | null {
    let el: HTMLElement | null =
      node.nodeType === Node.ELEMENT_NODE
        ? (node as HTMLElement)
        : node.parentElement;
    while (el) {
      if (el.classList?.contains("pa-page")) return el;
      el = el.parentElement;
    }
    return null;
  }

  /** 创建批注 */
  private async createAnnotation(
    text: string,
    rects: NormalizedRect[],
    page: number,
    options: Partial<Annotation> = {},
  ): Promise<void> {
    if (!this.file) return;
    const ann: Annotation = {
      id: nanoId(),
      pdfPath: this.file.path,
      color: this.currentColor,
      rects,
      text,
      page,
      hasCard: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      ...options,
    };
    this.annotations.push(ann);
    await this.store.upsert(ann.pdfPath, ann);
    this.redrawAll();
    this.cardLayer.setAll(this.annotations);
  }

  private async deleteAnnotation(ann: Annotation): Promise<void> {
    this.annotations = this.annotations.filter((a) => a.id !== ann.id);
    await this.store.remove(ann.pdfPath, ann.id);
    this.redrawAll();
    this.cardLayer.setAll(this.annotations);
  }

  private onHighlightClick(id: string, evt: MouseEvent): void {
    const ann = this.annotations.find((a) => a.id === id);
    if (!ann) return;

    if (evt.shiftKey || evt.button === 2) {
      // 右键 / Shift：菜单
      const menu = new Menu();
      (Object.keys(HIGHLIGHT_COLORS) as HighlightColorKey[]).forEach((k) => {
        menu.addItem((i) =>
          i.setTitle("改色：" + HIGHLIGHT_COLORS[k].label).onClick(async () => {
            ann.color = k;
            await this.store.upsert(ann.pdfPath, ann);
            this.redrawAll();
            this.cardLayer.setAll(this.annotations);
          }),
        );
      });
      menu.addSeparator();
      menu.addItem((i) =>
        i
          .setTitle(ann.hasCard ? "关闭批注卡片" : "添加批注卡片")
          .setIcon("sticky-note")
          .onClick(async () => {
            ann.hasCard = !ann.hasCard;
            await this.store.upsert(ann.pdfPath, ann);
            this.redrawAll();
            this.cardLayer.setAll(this.annotations);
            if (ann.hasCard) this.cardLayer.focus(ann.id);
          }),
      );
      menu.addItem((i) =>
        i
          .setTitle("删除批注")
          .setIcon("trash")
          .onClick(() => this.deleteAnnotation(ann)),
      );
      menu.showAtMouseEvent(evt);
    } else {
      // 普通点击：toggle 卡片
      if (!ann.hasCard) {
        ann.hasCard = true;
        this.store.upsert(ann.pdfPath, ann);
      }
      this.redrawAll();
      this.cardLayer.setAll(this.annotations);
      this.cardLayer.focus(ann.id);
    }
  }

  /** 区域框选模式 */
  private startRegionSelect(): void {
    new Notice("区域选择：在 PDF 上拖拽");
    const onMouseDown = (e: MouseEvent) => {
      const pageEl = this.findEnclosingPage(e.target as Node);
      if (!pageEl) return;
      e.preventDefault();

      const pageRect = pageEl.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;

      const box = document.createElement("div");
      box.className = "pa-region-box";
      pageEl.appendChild(box);

      const onMove = (ev: MouseEvent) => {
        const x = Math.min(ev.clientX, startX) - pageRect.left;
        const y = Math.min(ev.clientY, startY) - pageRect.top;
        const w = Math.abs(ev.clientX - startX);
        const h = Math.abs(ev.clientY - startY);
        box.style.left = `${x}px`;
        box.style.top = `${y}px`;
        box.style.width = `${w}px`;
        box.style.height = `${h}px`;
      };
      const onUp = (ev: MouseEvent) => {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
        this.pdfContainer.removeEventListener("mousedown", onMouseDown);

        const x = Math.min(ev.clientX, startX) - pageRect.left;
        const y = Math.min(ev.clientY, startY) - pageRect.top;
        const w = Math.abs(ev.clientX - startX);
        const h = Math.abs(ev.clientY - startY);
        box.remove();

        if (w < 5 || h < 5) return;
        const rect: NormalizedRect = {
          page: Number(pageEl.dataset.page),
          x: x / pageRect.width,
          y: y / pageRect.height,
          w: w / pageRect.width,
          h: h / pageRect.height,
        };
        this.createAnnotation("", [rect], rect.page);
      };
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    };
    this.pdfContainer.addEventListener("mousedown", onMouseDown, {
      once: true,
    });
  }

  /** 重绘所有图层 */
  redrawAll(): void {
    const containerRect = this.pdfContainer.getBoundingClientRect();
    const scrollTop = this.pdfContainer.scrollTop;
    const scrollLeft = this.pdfContainer.scrollLeft;

    // 把页位置收集起来
    const pageRects = new Map<
      number,
      { left: number; top: number; width: number; height: number }
    >();
    this.pageCanvases.forEach((el, p) => {
      const r = el.getBoundingClientRect();
      pageRects.set(p, {
        left: r.left - containerRect.left + scrollLeft,
        top: r.top - containerRect.top + scrollTop,
        width: r.width,
        height: r.height,
      });
    });

    this.highlightLayer.render(this.annotations, pageRects);
    this.connectorLayer.render(this.annotations, pageRects, this.sideBar);
  }
}
