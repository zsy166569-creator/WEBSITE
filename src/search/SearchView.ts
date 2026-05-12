import { ItemView, WorkspaceLeaf, TFile, Notice } from "obsidian";
import { Annotation, HIGHLIGHT_COLORS, HighlightColorKey } from "../types";
import { AnnotationStore } from "../storage/AnnotationStore";

export const VIEW_TYPE_PDF_SEARCH = "pdf-annotator-plus-search";

/**
 * 侧边栏：批注搜索视图。
 * 显示所有 PDF 的批注，可按颜色/关键词/标签过滤，点击跳转。
 */
export class AnnotationSearchView extends ItemView {
  private store: AnnotationStore;
  private keyword = "";
  private colorFilter: Set<HighlightColorKey> = new Set();
  private allCache: Annotation[] = [];

  constructor(leaf: WorkspaceLeaf, store: AnnotationStore) {
    super(leaf);
    this.store = store;
  }

  getViewType(): string {
    return VIEW_TYPE_PDF_SEARCH;
  }
  getDisplayText(): string {
    return "PDF 批注搜索";
  }
  getIcon(): string {
    return "search";
  }

  async onOpen(): Promise<void> {
    this.build();
    await this.reload();
  }

  async onClose(): Promise<void> {
    this.contentEl.empty();
  }

  /** 重新扫描 vault */
  async reload(): Promise<void> {
    this.allCache = await this.store.listAll();
    this.renderResults();
  }

  private build(): void {
    const root = this.contentEl;
    root.empty();
    root.addClass("pa-search-root");

    // 搜索栏
    const bar = root.createDiv({ cls: "pa-search-bar" });
    const input = bar.createEl("input", {
      type: "text",
      placeholder: "搜索批注正文 / 原文 / 标签...",
    });
    input.addEventListener("input", () => {
      this.keyword = input.value.trim().toLowerCase();
      this.renderResults();
    });

    const refresh = bar.createEl("button", { cls: "pa-btn", text: "⟳" });
    refresh.title = "重新扫描";
    refresh.onclick = () => this.reload();

    // 颜色过滤条
    const colorBar = root.createDiv({ cls: "pa-search-colors" });
    (Object.keys(HIGHLIGHT_COLORS) as HighlightColorKey[]).forEach((k) => {
      const c = HIGHLIGHT_COLORS[k];
      const sw = colorBar.createDiv({ cls: "pa-swatch" });
      sw.style.backgroundColor = c.value;
      sw.style.borderColor = c.border;
      sw.title = c.label + "（点击过滤）";
      sw.addEventListener("click", () => {
        if (this.colorFilter.has(k)) this.colorFilter.delete(k);
        else this.colorFilter.add(k);
        sw.toggleClass("pa-active", this.colorFilter.has(k));
        this.renderResults();
      });
    });

    root.createDiv({ cls: "pa-search-list" });
  }

  private renderResults(): void {
    const list = this.contentEl.querySelector<HTMLElement>(".pa-search-list");
    if (!list) return;
    list.empty();

    const kw = this.keyword;
    const filtered = this.allCache.filter((a) => {
      if (this.colorFilter.size && !this.colorFilter.has(a.color as HighlightColorKey)) return false;
      if (!kw) return true;
      const hay = `${a.text} ${a.comment ?? ""} ${(a.tags ?? []).join(" ")}`.toLowerCase();
      return hay.includes(kw);
    });

    const countEl = this.contentEl.createDiv({ cls: "pa-search-count" });
    countEl.textContent = `${filtered.length} / ${this.allCache.length} 条`;
    list.prepend(countEl);

    // 按 PDF 分组
    const groups = new Map<string, Annotation[]>();
    for (const a of filtered) {
      if (!groups.has(a.pdfPath)) groups.set(a.pdfPath, []);
      groups.get(a.pdfPath)!.push(a);
    }

    groups.forEach((items, pdfPath) => {
      const grp = list.createDiv({ cls: "pa-search-group" });
      const h = grp.createEl("div", {
        cls: "pa-search-group-title",
        text: `📄 ${pdfPath}（${items.length}）`,
      });
      h.addEventListener("click", () => this.openPdf(pdfPath));

      items
        .sort((a, b) => a.page - b.page)
        .forEach((a) => {
          const c = HIGHLIGHT_COLORS[a.color as HighlightColorKey] ?? HIGHLIGHT_COLORS.yellow;
          const row = grp.createDiv({ cls: "pa-search-item" });
          row.style.borderLeft = `3px solid ${c.border}`;
          row.innerHTML = `
            <div class="pa-search-head">
              <span class="pa-search-page">P${a.page}</span>
              <span class="pa-search-label" style="background:${c.value}">${c.label}</span>
            </div>
            <div class="pa-search-text">${escape(a.text || "（区域批注）")}</div>
            ${a.comment ? `<div class="pa-search-comment">💬 ${escape(a.comment)}</div>` : ""}
            ${a.tags?.length ? `<div class="pa-search-tags">${a.tags.map((t) => `#${escape(t)}`).join(" ")}</div>` : ""}
          `;
          row.addEventListener("click", () => this.openPdf(pdfPath));
        });
    });

    if (!filtered.length) {
      list.createDiv({ cls: "pa-empty", text: "无匹配批注。" });
    }
  }

  private async openPdf(pdfPath: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(pdfPath);
    if (!(file instanceof TFile)) {
      new Notice(`PDF 不存在：${pdfPath}`);
      return;
    }
    const leaf = this.app.workspace.getLeaf(false);
    await leaf.openFile(file);
  }
}

function escape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
