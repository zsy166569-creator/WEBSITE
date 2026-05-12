import { Annotation, HIGHLIGHT_COLORS } from "../types";

interface CardLayerOptions {
  cardWidth: number;
  onChange: (ann: Annotation) => void;
  onDelete: (ann: Annotation) => void;
}

/**
 * 侧边卡片列表。
 * 每条批注对应一张卡片，可编辑 comment、tags，可拖动调整垂直位置。
 * 卡片 DOM 带 `data-id`，供连接线层定位。
 */
export class CardLayer {
  private parent: HTMLElement;
  private cards = new Map<string, HTMLElement>();

  constructor(parent: HTMLElement, private opts: CardLayerOptions) {
    this.parent = parent;
  }

  setAll(annotations: Annotation[]): void {
    this.parent.empty();
    this.cards.clear();

    const withCards = annotations.filter((a) => a.hasCard);
    if (!withCards.length) {
      this.parent.createDiv({
        cls: "pa-empty",
        text: "暂无批注卡片。在高亮上点击即可添加。",
      });
      return;
    }

    // 按页码排序，再按 y 坐标
    withCards.sort(
      (a, b) =>
        a.page - b.page ||
        (a.rects[0]?.y ?? 0) - (b.rects[0]?.y ?? 0),
    );

    for (const ann of withCards) {
      this.parent.appendChild(this.renderCard(ann));
    }
  }

  focus(id: string): void {
    const el = this.cards.get(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.addClass("pa-card-flash");
    window.setTimeout(() => el.removeClass("pa-card-flash"), 1000);
    const ta = el.querySelector<HTMLTextAreaElement>(".pa-card-textarea");
    ta?.focus();
  }

  private renderCard(ann: Annotation): HTMLElement {
    const c = HIGHLIGHT_COLORS[ann.color] ?? HIGHLIGHT_COLORS.yellow;
    const card = document.createElement("div");
    card.className = "pa-card";
    card.dataset.id = ann.id;
    card.style.width = `${this.opts.cardWidth}px`;
    card.style.borderLeft = `4px solid ${c.border}`;

    // 头部：页码 + 颜色 + 操作
    const header = document.createElement("div");
    header.className = "pa-card-header";
    header.innerHTML = `
      <span class="pa-card-page">P${ann.page}</span>
      <span class="pa-card-label" style="background:${c.value}">${c.label}</span>
    `;
    const del = document.createElement("button");
    del.className = "pa-card-del";
    del.textContent = "×";
    del.title = "删除批注";
    del.onclick = () => this.opts.onDelete(ann);
    header.appendChild(del);
    card.appendChild(header);

    // 原文引用
    if (ann.text) {
      const quote = document.createElement("div");
      quote.className = "pa-card-quote";
      quote.textContent = ann.text.length > 200
        ? ann.text.slice(0, 200) + "…"
        : ann.text;
      card.appendChild(quote);
    }

    // 批注内容（可编辑）
    const ta = document.createElement("textarea");
    ta.className = "pa-card-textarea";
    ta.placeholder = "写下你的思考...（支持 Markdown）";
    ta.value = ann.comment ?? "";
    ta.rows = 4;
    let saveTimer: number | null = null;
    ta.addEventListener("input", () => {
      if (saveTimer !== null) window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => {
        ann.comment = ta.value;
        this.opts.onChange(ann);
      }, 400);
    });
    card.appendChild(ta);

    // 标签
    const tagsWrap = document.createElement("div");
    tagsWrap.className = "pa-card-tags";
    const tagInput = document.createElement("input");
    tagInput.type = "text";
    tagInput.placeholder = "标签（空格分隔）";
    tagInput.value = (ann.tags ?? []).join(" ");
    tagInput.addEventListener("change", () => {
      ann.tags = tagInput.value.split(/\s+/).filter(Boolean);
      this.opts.onChange(ann);
    });
    tagsWrap.appendChild(tagInput);
    card.appendChild(tagsWrap);

    this.cards.set(ann.id, card);
    return card;
  }
}
