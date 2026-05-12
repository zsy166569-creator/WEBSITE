import { HIGHLIGHT_COLORS, HighlightColorKey } from "../types";

/**
 * 工具栏里的颜色选择器：8 个小圆点。
 */
export class ColorPicker {
  private parent: HTMLElement;
  private current: HighlightColorKey;
  private onChange: (c: HighlightColorKey) => void;
  private swatches = new Map<HighlightColorKey, HTMLElement>();

  constructor(
    parent: HTMLElement,
    initial: HighlightColorKey,
    onChange: (c: HighlightColorKey) => void,
  ) {
    this.parent = parent;
    this.current = initial;
    this.onChange = onChange;
  }

  render(): void {
    const wrap = this.parent.createDiv({ cls: "pa-colors" });
    (Object.keys(HIGHLIGHT_COLORS) as HighlightColorKey[]).forEach((k) => {
      const c = HIGHLIGHT_COLORS[k];
      const sw = wrap.createDiv({ cls: "pa-swatch" });
      sw.style.backgroundColor = c.value;
      sw.style.borderColor = c.border;
      sw.title = c.label;
      sw.dataset.color = k;
      sw.addEventListener("click", () => this.select(k));
      this.swatches.set(k, sw);
    });
    this.select(this.current);
  }

  select(k: HighlightColorKey): void {
    this.current = k;
    this.swatches.forEach((el, key) =>
      el.toggleClass("pa-active", key === k),
    );
    this.onChange(k);
  }
}
