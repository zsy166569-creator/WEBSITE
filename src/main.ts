import {
  Plugin,
  TFile,
  WorkspaceLeaf,
  Notice,
  addIcon,
} from "obsidian";
import { DEFAULT_SETTINGS, PluginSettings } from "./types";
import { AnnotationStore } from "./storage/AnnotationStore";
import { PDFAnnotatorView, VIEW_TYPE_PDF_ANNOTATOR } from "./views/PDFAnnotatorView";
import {
  AnnotationSearchView,
  VIEW_TYPE_PDF_SEARCH,
} from "./search/SearchView";
import { PdfAnnotatorSettingTab } from "./settings/SettingsTab";

export default class PdfAnnotatorPlus extends Plugin {
  settings!: PluginSettings;
  store!: AnnotationStore;

  async onload(): Promise<void> {
    console.log("[PDFAnnotator] loading plugin");
    await this.loadSettings();
    this.store = new AnnotationStore(this.app, this.settings);

    // 注册自定义 PDF 视图
    this.registerView(
      VIEW_TYPE_PDF_ANNOTATOR,
      (leaf) => new PDFAnnotatorView(leaf, this.settings, this.store),
    );
    // 让插件能打开 .pdf 文件
    this.registerExtensions(["pdf"], VIEW_TYPE_PDF_ANNOTATOR);

    // 注册搜索视图
    this.registerView(
      VIEW_TYPE_PDF_SEARCH,
      (leaf) => new AnnotationSearchView(leaf, this.store),
    );

    // 侧边栏打开批注搜索
    this.addRibbonIcon("search", "PDF 批注搜索", () =>
      this.activateSearchView(),
    );

    // 命令
    this.addCommand({
      id: "open-pdf-search",
      name: "打开 PDF 批注搜索",
      callback: () => this.activateSearchView(),
    });
    this.addCommand({
      id: "toggle-one-click-highlight",
      name: "切换一键高亮",
      callback: async () => {
        this.settings.oneClickHighlight = !this.settings.oneClickHighlight;
        await this.saveSettings();
        new Notice(
          `一键高亮：${this.settings.oneClickHighlight ? "开" : "关"}`,
        );
      },
    });

    // 设置页
    this.addSettingTab(new PdfAnnotatorSettingTab(this.app, this));
  }

  async onunload(): Promise<void> {
    await this.store?.flush();
    this.app.workspace.detachLeavesOfType(VIEW_TYPE_PDF_ANNOTATOR);
    this.app.workspace.detachLeavesOfType(VIEW_TYPE_PDF_SEARCH);
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign(
      {},
      DEFAULT_SETTINGS,
      await this.loadData(),
    );
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    this.store?.updateSettings(this.settings);
  }

  async activateSearchView(): Promise<void> {
    const { workspace } = this.app;
    let leaf: WorkspaceLeaf | null =
      workspace.getLeavesOfType(VIEW_TYPE_PDF_SEARCH)[0] ?? null;
    if (!leaf) {
      leaf = workspace.getRightLeaf(false);
      await leaf!.setViewState({ type: VIEW_TYPE_PDF_SEARCH, active: true });
    }
    workspace.revealLeaf(leaf!);
  }
}
