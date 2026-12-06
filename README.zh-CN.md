<p align="center">
  <img src="src/app/icon.svg" width="96" height="96" alt="CarpeShot 标志">
</p>

# CarpeShot

[**English**](README.md) | **简体中文**

**截图美化器 —— 开源、免费、无水印、免登录。**

拖入截图，套上渐变背景、浏览器/设备边框、标注与打码，导出最高 6K 的 PNG 或循环 MP4。全部在浏览器本地渲染，项目保存在 IndexedDB。

灵感来自 [PostSpark](https://postspark.app/)，独立实现；背景、边框、模板全部由代码生成，不打包任何第三方素材。

![CarpeShot 编辑器](docs/editor-zh.png)

## 功能

- **画布**：拖放、粘贴、选择文件或 URL 抓屏导入，支持多张截图
- **美化**：渐变、纯色、网格渐变、背景图上传、颗粒、留白、圆角、多层柔和阴影、透明导出；会根据**所有可见前景截图**合并提取调色板（点色块设纯色，Apply 生成协调渐变）
- **边框**：浏览器窗框，以及 **43 款设备样机**（iPhone、Android、iPad、MacBook、Dell、iMac、显示器、Apple Watch、Apple TV），支持配色与横竖屏；录屏可在设备屏幕内播放
- **布局**：单机、双机、三机与「笔记本 + 手机」响应式组合
- **变换**：截图与文字/贴纸标注支持真正的 3D 透视倾斜（homography）与 Z 轴旋转；选中截图后按住中键拖动，或使用面板里的 tilt 触控板调整；文字和贴纸同样支持中键拖动 tilt；标注可旋转
- **标注**：文字、矩形、椭圆、箭头、手绘、Emoji 贴纸、可编辑代码卡片（行号、diff 高亮、四套主题）
- **社交**：把 X / Bluesky 帖子链接变成分享卡片（Bluesky 含头像、图片、引用与回复）
- **打码**：模糊/马赛克区域，直接采样下方截图（适合掩盖邮箱、Token、ID）
- **模板**：截图、社交（X / Bluesky / 竖版 / 方图）、代码、设备展示、3D 倾斜
- **背景效果**：暗角、模糊/饱和度/不透明度、点/网格/斜线/十字图案、纹理阴影（条纹/百叶/树叶…可叠加或垫底）、正片叠底叠色、运动时的视差
- **卡片**：边框预设（Sharp/Smooth/Round）、阴影预设（None/Spread/Hug）及强度与 9 向光源
- **字体**：文字可选 Inter/Segoe/Georgia/Arial，代码可选 JetBrains Mono/Consolas/Courier/系统等宽
- **时间轴**：快照式关键帧——移动播放头后直接在右侧属性面板改任意属性（位置、缩放、旋转、圆角、3D tilt、阴影、不透明度、标注字号、背景效果），改动自动写入关键帧；关键帧可复制粘贴到任意时刻；提供 5 种缓动，可按段或按属性单独设置；MP4/WebM 按关键帧导出
- **导出**：PNG / JPG / WebP（原始、2x、4K、6K）、复制到剪贴板、MP4/WebM 动画（2K、最高 60fps、六种动效）
- **项目**：IndexedDB 自动保存、项目列表、`.carpeshot` 场景文件（带版本号的 JSON）
- **技术栈**：Next.js 16 · React 19 · Konva · shadcn/ui（Radix）· Tailwind CSS 4 · Zustand
- **URL 抓屏**（可选）：Playwright 无头抓取，带 SSRF 防护
- **PWA**：可安装到桌面，离线缓存应用外壳
- **主题**：暖纸张（浅色）与深色工作室两套配色，顶栏切换并记住选择；界面强调色自动取自前景调色板，并按明暗主题调整明度
- **中英双语**：顶栏一键切换简体中文与英文，语言选择按浏览器保存
- **扩展**：Chrome / Firefox 抓屏扩展，以及把代码选区发送到编辑器的 VS Code 命令

## 快速开始

```bash
npm install
npm run dev
```

访问 http://localhost:3000。URL 抓屏需额外执行一次 `npm run capture:setup`（安装 Playwright 与 Chromium），然后重启开发服务器。

## 致谢

本项目代码由 DeepSeek 编写。

## 许可证

MIT，见 [LICENSE](LICENSE)。
