# PDF Annotator Plus

一个 **Obsidian 插件**，为 PDF 阅读提供更强的批注体验：

- 🎨 **8 种预设高亮颜色**（重点 / 理解 / 定义 / 质疑 / 引用 / 待查 / 灵感 / 次要）
- ⚡ **一键高亮**：选中文字即自动高亮（可关闭，关闭后弹菜单选颜色）
- ◻ **区域框选高亮**：扫描版 PDF 也能标注
- 💬 **侧边批注卡片**：从高亮连出曲线到侧栏卡片，支持 Markdown 批注 + 标签
- 🔗 **连接线可视化**：SVG 贝塞尔曲线，一目了然哪条高亮对应哪条笔记
- 🔍 **全局批注搜索**：侧边栏视图，按颜色 / 关键词 / 标签过滤所有 PDF 的批注
- 📝 **存为 Markdown**：每个 PDF 对应一份 `xxx.pdf.md`，天然融入 Obsidian 双链、图谱、全文搜索

## 📦 本地构建与安装（Windows + VS Code）

### 先决条件
- Node.js 18+ （你已装好）
- Obsidian 1.4 或更高

### 步骤

```bash
# 1. 克隆
git clone https://github.com/zsy166569-creator/WEBSITE.git pdf-annotator-plus
cd pdf-annotator-plus

# 2. 安装依赖
npm install

# 3. 构建
npm run build

# 这会生成 main.js
```

### 安装到 Obsidian

把下面 3 个文件复制到你的 vault 插件目录：

```
<你的 vault>/.obsidian/plugins/pdf-annotator-plus/
├── main.js        ← 构建产物
├── manifest.json
└── styles.css
```

然后在 Obsidian 里：
1. 设置 → 第三方插件 → 关闭安全模式
2. 刷新已安装插件列表，启用 **PDF Annotator Plus**

### 开发模式（热重载）

```bash
npm run dev
```

会监视源码变化并重新打包到 `main.js`。配合 [hot-reload 插件](https://github.com/pjeby/hot-reload) 效果更好。

## 🎬 使用指南

### 创建高亮
1. 打开任一 `.pdf` 文件（插件会接管 PDF 视图）
2. 从顶部工具栏选颜色
3. 在 PDF 上**选中文字** → 自动高亮
4. 或点击「◻ 区域框选」→ 拖拽画框

### 添加批注卡片
- 点击任一高亮 → 侧边栏弹出对应卡片 → 输入批注（支持 Markdown）
- 卡片与高亮之间自动绘制连接线

### 改色 / 删除
- **右键**（或 Shift+左键）任一高亮 → 菜单可改色 / 切换卡片 / 删除

### 全局批注搜索
- 左侧栏点 🔍 图标，或 `Ctrl+P` → "打开 PDF 批注搜索"
- 支持关键词 + 颜色过滤
- 点击任意批注跳到对应 PDF

## 📂 数据存在哪？

每个 PDF 对应一份 sidecar 笔记，默认存在 PDF 同目录：

```
我的论文/
├── paper.pdf
└── paper.pdf.md    ← 批注在这里
```

`paper.pdf.md` 的结构：

```markdown
---
pdf-annotator-plus: true
pdf: "我的论文/paper.pdf"
version: 1
---

# paper.pdf — 批注

## 批注列表

### 🟡 第 3 页 · 黄色·重点
- id: `abc123`
- 标签：#核心观点

**原文：**
> 作者认为...

**批注：**
> 我的思考...

## 结构化数据
\`\`\`pdf-annotator-data
{ ...JSON... }
\`\`\`
```

你可以**直接手动编辑"批注"段落的文字**，插件会自动保留。

## ⚙️ 设置项

| 设置 | 说明 |
|------|------|
| 默认高亮颜色 | 新建高亮时的默认色 |
| 一键高亮 | 开/关选中文字自动高亮 |
| 默认显示卡片 | 打开 PDF 时是否展开侧栏 |
| 卡片宽度 | 180~400 px |
| 存储位置 | sidecar（同目录）或统一文件夹 |

## 🗂️ 项目结构

```
.
├── manifest.json
├── package.json
├── tsconfig.json
├── esbuild.config.mjs
├── styles.css
└── src/
    ├── main.ts               # 插件入口
    ├── types.ts              # 数据类型 + 预设颜色
    ├── storage/
    │   └── AnnotationStore.ts  # 读写 sidecar Markdown
    ├── views/
    │   ├── PDFAnnotatorView.ts # 主视图 + pdf.js 渲染
    │   ├── HighlightLayer.ts   # 彩色高亮方块
    │   ├── CardLayer.ts        # 侧边卡片
    │   └── ConnectorLayer.ts   # SVG 连接线
    ├── components/
    │   └── ColorPicker.ts      # 颜色选择器
    ├── search/
    │   └── SearchView.ts       # 全局批注搜索
    ├── settings/
    │   └── SettingsTab.ts      # 设置页
    └── utils/
        └── id.ts               # 短 ID 生成
```

## 🚧 已知限制 / TODO

- [ ] 卡片位置不持久化（目前按页码自动排序；后续支持拖动 + 保存 `cardOffset`）
- [ ] 高亮跨页时连线只挂到首个矩形
- [ ] 未实现 PDF 缩放 / 翻页工具栏（依赖 pdf.js 自带，可按需扩展）
- [ ] 区域批注暂不支持 OCR（可后续接 tesseract）
- [ ] 尚未做 e2e 测试

## 🪪 License

MIT
