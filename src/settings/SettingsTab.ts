import { App, PluginSettingTab, Setting } from "obsidian";
import { HIGHLIGHT_COLORS, HighlightColorKey, PluginSettings } from "../types";
import type PdfAnnotatorPlus from "../main";

export class PdfAnnotatorSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: PdfAnnotatorPlus) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "PDF Annotator Plus 设置" });

    const s = this.plugin.settings;

    new Setting(containerEl)
      .setName("默认高亮颜色")
      .setDesc("新建高亮时的默认颜色")
      .addDropdown((d) => {
        (Object.keys(HIGHLIGHT_COLORS) as HighlightColorKey[]).forEach((k) =>
          d.addOption(k, HIGHLIGHT_COLORS[k].label),
        );
        d.setValue(s.defaultColor).onChange(async (v) => {
          s.defaultColor = v as HighlightColorKey;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("一键高亮")
      .setDesc("选中文字后自动高亮（关闭则弹出颜色菜单）")
      .addToggle((t) =>
        t.setValue(s.oneClickHighlight).onChange(async (v) => {
          s.oneClickHighlight = v;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("默认显示卡片")
      .setDesc("打开 PDF 时默认展开侧边卡片栏")
      .addToggle((t) =>
        t.setValue(s.showCardsByDefault).onChange(async (v) => {
          s.showCardsByDefault = v;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("卡片宽度")
      .setDesc("侧边批注卡片宽度（像素）")
      .addSlider((sl) =>
        sl
          .setLimits(180, 400, 10)
          .setValue(s.cardWidth)
          .setDynamicTooltip()
          .onChange(async (v) => {
            s.cardWidth = v;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("存储位置")
      .setDesc("批注保存到同名 .md（推荐）或统一文件夹")
      .addDropdown((d) =>
        d
          .addOption("sidecar", "PDF 同目录（xxx.pdf.md）")
          .addOption("vault-folder", "统一文件夹")
          .setValue(s.storageMode)
          .onChange(async (v) => {
            s.storageMode = v as "sidecar" | "vault-folder";
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("统一文件夹路径")
      .setDesc("仅当存储位置选择「统一文件夹」时生效")
      .addText((t) =>
        t
          .setPlaceholder(".pdf-annotations")
          .setValue(s.sidecarFolder)
          .onChange(async (v) => {
            s.sidecarFolder = v || ".pdf-annotations";
            await this.plugin.saveSettings();
          }),
      );
  }
}
