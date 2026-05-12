/**
 * 最小类型声明 stub —— 仅在没有安装 `obsidian` 包时使用（CI 预检）。
 * 本地开发请运行 `npm install`，此文件会被真正的 `obsidian/obsidian.d.ts` 覆盖/忽略。
 *
 * 如果你已 `npm install obsidian` 并遇到类型冲突，可以删除本文件。
 */
declare module "obsidian" {
  export class Plugin {
    app: App;
    manifest: any;
    constructor(app: App, manifest: any);
    onload(): Promise<void> | void;
    onunload(): Promise<void> | void;
    loadData(): Promise<any>;
    saveData(data: any): Promise<void>;
    registerView(type: string, creator: (leaf: WorkspaceLeaf) => any): void;
    registerExtensions(exts: string[], viewType: string): void;
    addRibbonIcon(icon: string, title: string, cb: (evt: MouseEvent) => any): HTMLElement;
    addCommand(cmd: { id: string; name: string; callback?: () => any; hotkeys?: any[] }): void;
    addSettingTab(tab: any): void;
  }
  export class Notice { constructor(msg: string, timeout?: number); }
  export class TFile {
    path: string;
    name: string;
    basename: string;
    extension: string;
  }
  export interface WorkspaceLeaf {
    openFile(f: TFile): Promise<void>;
    setViewState(s: any): Promise<void>;
    view: any;
  }
  export interface App {
    vault: Vault;
    workspace: Workspace;
    metadataCache: MetadataCache;
  }
  export interface Vault {
    read(f: TFile): Promise<string>;
    readBinary(f: TFile): Promise<ArrayBuffer>;
    modify(f: TFile, content: string): Promise<void>;
    create(path: string, content: string): Promise<TFile>;
    createFolder(path: string): Promise<void>;
    getAbstractFileByPath(path: string): TFile | null | any;
    getFiles(): TFile[];
    getMarkdownFiles(): TFile[];
  }
  export interface MetadataCache {
    getFileCache(f: TFile): any;
  }
  export interface Workspace {
    getLeaf(split?: boolean): WorkspaceLeaf;
    getRightLeaf(split: boolean): WorkspaceLeaf | null;
    getLeavesOfType(type: string): WorkspaceLeaf[];
    revealLeaf(leaf: WorkspaceLeaf): void;
    detachLeavesOfType(type: string): void;
  }
  export class FileView {
    contentEl: HTMLElement;
    app: App;
    file: TFile | null;
    leaf: WorkspaceLeaf;
    constructor(leaf: WorkspaceLeaf);
    getViewType(): string;
    getDisplayText(): string;
    getIcon(): string;
    canAcceptExtension(ext: string): boolean;
    onLoadFile(f: TFile): Promise<void>;
    onUnloadFile(f: TFile): Promise<void>;
  }
  export class ItemView {
    contentEl: HTMLElement;
    app: App;
    leaf: WorkspaceLeaf;
    constructor(leaf: WorkspaceLeaf);
    getViewType(): string;
    getDisplayText(): string;
    getIcon(): string;
    onOpen(): Promise<void>;
    onClose(): Promise<void>;
  }
  export class Menu {
    addItem(cb: (item: MenuItem) => any): this;
    addSeparator(): this;
    showAtPosition(pos: { x: number; y: number }): this;
    showAtMouseEvent(evt: MouseEvent): this;
  }
  export interface MenuItem {
    setTitle(title: string): this;
    setIcon(icon: string): this;
    onClick(cb: (evt: any) => any): this;
  }
  export function normalizePath(path: string): string;
  export function stringifyYaml(obj: any): string;
  export function parseYaml(raw: string): any;
  export function addIcon(id: string, svg: string): void;
  export class PluginSettingTab {
    containerEl: HTMLElement;
    constructor(app: App, plugin: Plugin);
    display(): void;
  }
  export class Setting {
    constructor(containerEl: HTMLElement);
    setName(n: string): this;
    setDesc(d: string): this;
    addText(cb: (t: TextComponent) => any): this;
    addToggle(cb: (t: ToggleComponent) => any): this;
    addDropdown(cb: (d: DropdownComponent) => any): this;
    addSlider(cb: (s: SliderComponent) => any): this;
  }
  export interface TextComponent {
    setPlaceholder(s: string): this;
    setValue(v: string): this;
    onChange(cb: (v: string) => any): this;
  }
  export interface ToggleComponent {
    setValue(v: boolean): this;
    onChange(cb: (v: boolean) => any): this;
  }
  export interface DropdownComponent {
    addOption(k: string, v: string): this;
    setValue(v: string): this;
    onChange(cb: (v: string) => any): this;
  }
  export interface SliderComponent {
    setLimits(min: number, max: number, step: number): this;
    setValue(v: number): this;
    setDynamicTooltip(): this;
    onChange(cb: (v: number) => any): this;
  }
}

// Obsidian 在 HTMLElement 上扩展的辅助方法
interface HTMLElement {
  empty(): void;
  createDiv(options?: { cls?: string; text?: string }): HTMLDivElement;
  createEl<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    options?: { cls?: string; text?: string; type?: string; placeholder?: string },
  ): HTMLElementTagNameMap[K];
  addClass(cls: string): void;
  removeClass(cls: string): void;
  toggleClass(cls: string, value?: boolean): void;
  hasClass(cls: string): boolean;
}
