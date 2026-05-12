import { App, TFile, normalizePath, stringifyYaml, parseYaml } from "obsidian";
import {
  Annotation,
  HIGHLIGHT_COLORS,
  PdfAnnotationFile,
  PluginSettings,
} from "../types";

/**
 * 批注持久化到 Markdown 文件。
 *
 * 对每个 PDF 生成一份 sidecar 笔记，例如 `paper.pdf.md`。
 * 文件结构：
 *
 *   ---
 *   pdf-annotator-plus: true
 *   pdf: "paper.pdf"
 *   version: 1
 *   ---
 *
 *   # paper.pdf — 批注
 *
 *   > 由 PDF Annotator Plus 自动维护。可在此文件中手动编辑 `comment` 字段，插件会保留。
 *
 *   ## 批注列表
 *
 *   ### 🟡 P3 "某段原文..."
 *   - id: `xxxx`
 *   - color: yellow
 *   - page: 3
 *   - tags: #重点
 *
 *   **批注：**
 *   > 这是我的思考...
 *
 *   ```pdf-annotator-data
 *   { ...全量结构化 JSON... }
 *   ```
 *
 * 解析时以 ```pdf-annotator-data``` 代码块为准；Markdown 部分只用于展示和全文搜索。
 */
export class AnnotationStore {
  private cache = new Map<string, PdfAnnotationFile>();
  private dirty = new Set<string>();
  private saveTimer: number | null = null;

  private static readonly DATA_FENCE = "pdf-annotator-data";

  constructor(private app: App, private settings: PluginSettings) {}

  async load(pdfPath: string): Promise<PdfAnnotationFile> {
    if (this.cache.has(pdfPath)) return this.cache.get(pdfPath)!;

    const sidecarPath = this.getSidecarPath(pdfPath);
    const file = this.app.vault.getAbstractFileByPath(sidecarPath);

    let data: PdfAnnotationFile;
    if (file instanceof TFile) {
      try {
        const raw = await this.app.vault.read(file);
        data = this.parseMarkdown(raw, pdfPath);
      } catch (e) {
        console.error("[PDFAnnotator] parse error", sidecarPath, e);
        data = this.empty(pdfPath);
      }
    } else {
      data = this.empty(pdfPath);
    }

    this.cache.set(pdfPath, data);
    return data;
  }

  async upsert(pdfPath: string, ann: Annotation): Promise<void> {
    const data = await this.load(pdfPath);
    const idx = data.annotations.findIndex((a) => a.id === ann.id);
    ann.updatedAt = Date.now();
    if (idx >= 0) data.annotations[idx] = ann;
    else data.annotations.push(ann);
    this.markDirty(pdfPath);
  }

  async remove(pdfPath: string, id: string): Promise<void> {
    const data = await this.load(pdfPath);
    data.annotations = data.annotations.filter((a) => a.id !== id);
    this.markDirty(pdfPath);
  }

  /** 扫描 vault 所有 sidecar，收集批注（用于搜索视图） */
  async listAll(): Promise<Annotation[]> {
    const all: Annotation[] = [];
    const files = this.app.vault.getMarkdownFiles();
    for (const f of files) {
      const cache = this.app.metadataCache.getFileCache(f);
      if (!cache?.frontmatter?.["pdf-annotator-plus"]) continue;
      try {
        const raw = await this.app.vault.read(f);
        const parsed = this.parseMarkdown(raw, cache.frontmatter.pdf ?? f.path);
        all.push(...parsed.annotations);
      } catch (_) {
        /* skip */
      }
    }
    return all;
  }

  private markDirty(pdfPath: string): void {
    this.dirty.add(pdfPath);
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.flush(), 500);
  }

  async flush(): Promise<void> {
    for (const pdfPath of this.dirty) {
      const data = this.cache.get(pdfPath);
      if (!data) continue;
      await this.writeSidecar(pdfPath, data);
    }
    this.dirty.clear();
    this.saveTimer = null;
  }

  private async writeSidecar(
    pdfPath: string,
    data: PdfAnnotationFile,
  ): Promise<void> {
    const path = this.getSidecarPath(pdfPath);
    const content = this.renderMarkdown(data);
    const existing = this.app.vault.getAbstractFileByPath(path);
    if (existing instanceof TFile) {
      await this.app.vault.modify(existing, content);
    } else {
      const folder = path.substring(0, path.lastIndexOf("/"));
      if (folder && !this.app.vault.getAbstractFileByPath(folder)) {
        await this.app.vault.createFolder(folder).catch(() => {});
      }
      await this.app.vault.create(path, content);
    }
  }

  private getSidecarPath(pdfPath: string): string {
    if (this.settings.storageMode === "vault-folder") {
      const safe = pdfPath.replace(/[/\\]/g, "__");
      return normalizePath(`${this.settings.sidecarFolder}/${safe}.md`);
    }
    return normalizePath(`${pdfPath}.md`);
  }

  private empty(pdfPath: string): PdfAnnotationFile {
    return { pdfPath, annotations: [], version: 1 };
  }

  /** 生成 Markdown 文本 */
  private renderMarkdown(data: PdfAnnotationFile): string {
    const fm = stringifyYaml({
      "pdf-annotator-plus": true,
      pdf: data.pdfPath,
      version: data.version,
      count: data.annotations.length,
    });

    const sorted = [...data.annotations].sort(
      (a, b) => a.page - b.page || a.createdAt - b.createdAt,
    );

    const body = sorted
      .map((a) => {
        const c = HIGHLIGHT_COLORS[a.color];
        const emoji = colorEmoji(a.color);
        const tags = a.tags?.length ? a.tags.map((t) => `#${t}`).join(" ") : "";
        const quote = a.text
          ? a.text
              .split("\n")
              .map((l) => `> ${l}`)
              .join("\n")
          : "> _(区域批注，无文字)_";
        const comment = a.comment
          ? a.comment
              .split("\n")
              .map((l) => `> ${l}`)
              .join("\n")
          : "> _(暂无批注)_";
        return [
          `### ${emoji} 第 ${a.page} 页 · ${c.label}`,
          `- id: \`${a.id}\``,
          `- 创建：${new Date(a.createdAt).toLocaleString()}`,
          tags ? `- 标签：${tags}` : "",
          ``,
          `**原文：**`,
          quote,
          ``,
          `**批注：**`,
          comment,
          ``,
        ]
          .filter(Boolean)
          .join("\n");
      })
      .join("\n---\n\n");

    const json = JSON.stringify(data, null, 2);

    return [
      `---\n${fm}---`,
      ``,
      `# ${data.pdfPath} — 批注`,
      ``,
      `> 由 **PDF Annotator Plus** 自动维护。你可以直接编辑"批注"段落的文字，插件会保留；其他字段请勿手动修改。`,
      ``,
      `**共 ${data.annotations.length} 条批注**`,
      ``,
      `## 批注列表`,
      ``,
      body || "_(暂无批注)_",
      ``,
      `## 结构化数据`,
      ``,
      "```" + AnnotationStore.DATA_FENCE,
      json,
      "```",
      ``,
    ].join("\n");
  }

  /** 从 Markdown 文本解析 */
  private parseMarkdown(raw: string, pdfPath: string): PdfAnnotationFile {
    // 提取 ```pdf-annotator-data``` 代码块
    const fence = new RegExp(
      "```" + AnnotationStore.DATA_FENCE + "\\s*\\n([\\s\\S]*?)\\n```",
      "m",
    );
    const m = raw.match(fence);
    if (m) {
      try {
        const data = JSON.parse(m[1]) as PdfAnnotationFile;
        // 合并用户手动编辑的 comment 文字（从 Markdown 段落中重新抽取）
        this.mergeEditedComments(raw, data);
        return data;
      } catch (e) {
        console.error("[PDFAnnotator] bad json in sidecar", e);
      }
    }
    // 旧格式兜底：尝试读 frontmatter
    try {
      const fmMatch = raw.match(/^---\n([\s\S]*?)\n---/);
      if (fmMatch) {
        const fm = parseYaml(fmMatch[1]);
        if (fm?.pdf) pdfPath = fm.pdf;
      }
    } catch (_) { /* ignore */ }
    return this.empty(pdfPath);
  }

  /**
   * 从 Markdown 段落回读用户修改的 comment。
   * 规则：每个批注段落形如 `### ...` 下方，找 `**批注：**` 后的 `>` 引用块。
   */
  private mergeEditedComments(raw: string, data: PdfAnnotationFile): void {
    for (const ann of data.annotations) {
      const idx = raw.indexOf("`" + ann.id + "`");
      if (idx < 0) continue;
      const slice = raw.slice(idx, idx + 4000);
      const cm = slice.match(/\*\*批注：\*\*\n((?:>.*\n?)+)/);
      if (cm) {
        const edited = cm[1]
          .split("\n")
          .map((l) => l.replace(/^> ?/, ""))
          .join("\n")
          .trim();
        if (edited && edited !== "_(暂无批注)_") ann.comment = edited;
      }
    }
  }

  updateSettings(settings: PluginSettings): void {
    this.settings = settings;
  }
}

function colorEmoji(c: string): string {
  return (
    { yellow: "🟡", green: "🟢", blue: "🔵", red: "🔴", purple: "🟣", orange: "🟠", pink: "🩷", gray: "⚫" } as Record<string, string>
  )[c] ?? "🟡";
}
