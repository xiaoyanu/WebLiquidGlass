# WebLiquidGlass 后续计划

## 当前状态

- Step 1–9 已完成基础液态玻璃渲染、交互动画、相邻玻璃融合、按钮、开关、滑块、分段选择器、Tab Bar 和相册示例。
- Step 10 已接入原生表单并增加 `liquid-checkbox`。Switch、Slider、Segmented 和 Checkbox 支持 `name`、`form`、禁用和 `form.reset()`。首次连接时记录初始状态，程序赋值和重置不触发 `input` 或 `change`。Tab Bar 保持独立。
- `step-10.html` 可预览同名字段和禁用控件的实际提交结果。HTML、Vue、React、Next.js 示例已同步。运行 `npm test` 和 `npm run test:frameworks` 验证。
- 两个参考仓库均以项目根目录为基准，优先对照本地源码。`.local/` 已被 Git 忽略，换设备后需单独确认。
  - `.local/kyant0-ref/` 对应 `Kyant0/AndroidLiquidGlass`。
  - `.local/bilal-ref/` 对应 `bilalgursen/liquid-glass`。
- Tab Bar 已按 iOS 实机录屏继续收敛到 WebGL2。移动和长按使用独立的宽高膨胀，标签纹理固定在 Tab 条坐标系内，由 Shader 连续放大、折射和色散。没有引入 SVG Filter 或 `backdrop-filter`。

### Step 11  分层背景和动态场景（已完成）

- 保留 Image、Video、Canvas 接口。Canvas 绘制后调用 `stage.invalidate()`，更改画布宽高会自动刷新。镜片位置和尺寸变化复用已上传的背景，页面隐藏时暂停绘制。
- 滑块和 Tab 镜片按需采样舞台中的局部区域。Step 11 是背景 API 更新，没有独立示例页。

### Step 12  复合表面和浮层（已完成）

- 新增 `liquid-card`、`liquid-popover`、`liquid-select`、`liquid-dialog`、`liquid-menu`。Select 使用 `liquid-option` 并接入原生表单、禁用和重置。
- 浮层跟随滚动、窗口尺寸和 RTL 调整位置。支持边缘翻转、键盘导航、Escape、外部点击和焦点返回。Dialog 通过原生 `showModal()` 限制焦点。
- 舞台共用一个 WebGL2 上下文。选择框采样下方卡片，顶层面板由 WebGL2 按舞台坐标渲染，再由小画布显示。没有可用背景或 WebGL2 时保留实色底和原生交互。
- `step-12.html` 演示切换风景、查看导出说明、选比例、预览和下载 JPG。运行 `npm run build` 后可直接打开 `offline/step-12.html`。新测试位于 `tests/surfaces.test.mjs`，包含窄屏触摸下载、实际图片尺寸、浮层超出舞台和动态背景刷新。
- 以 Step 8 主透镜为透明度参照。面板默认不染色，文字下的背景用 WebGL2 做 3.5 px 高斯模糊，边缘保留折射和反光。可用 `blur-radius="0"` 关闭模糊。Popover、Select、Menu 和 Dialog 保留原有的关闭流程。
- 本轮 `npm test` 通过 87 项测试和 JSX 类型检查，`npm run test:frameworks` 通过 Vue、React、Next.js 集成验证。Chromium 和 WebKit 已模拟触摸检查竖屏、横屏及键盘焦点，尚未在 iPhone 真机上验证。

### Step 13  异步业务交互（已实现）

- `liquid-slide-confirm`、`liquid-action-button` 和 `liquid-toast` 复用舞台的 WebGL2 上下文与透明材质。滑动确认和异步按钮支持 Promise、失败重试和重置。通知支持暂停、关闭及滑动移除。
- `offline/step-13.html` 演示页内收藏、撤销和下载原始 JPEG。切图后旧任务失效。测试见 `tests/async.test.mjs`。
- 检查材质时使用浅色、深色及细节密集的背景。取样确认纯色区域保持原色，文字后的纹理适当柔化。Step 8 主透镜只用作材质参照。
- 组件文字阴影被截断的问题已在 `df2e16b` 修复并推送。该提交通过了 105 项测试、JSX 类型检查及 Vue、React、Next.js 集成验证。

### Step 14  轮播、手风琴与照片详情转场（进行中，2026-12-19 暂停）

运行 `npm run build` 后打开 `offline/step-14.html`。开发环境可直接访问 `/step-14.html`。左右拖动轮播，点中间照片进入详情，切换「画面手记」和「照片信息」，然后返回影集。返回后应保留照片位置和焦点。

#### 已实现

- `src/carousel.ts` 提供 `liquid-carousel`，支持 `index`、`previous()`、`next()`、`change`、RTL、拖动、取消和松手回弹。横向移动 6 px 后接管拖动，相邻照片缩至 90% 并降低到 50% 不透明度。已修正从照片接管触摸时误判为取消的问题。
- `src/accordion.ts` 提供 `liquid-accordion` 和 `liquid-accordion-item`。一次展开一项，支持禁用、方向键、Home、End 和 Escape。默认胶囊高 56 px、圆角 28 px，宽高同步变化 450 ms。正文延迟 150 ms 从下方 16 px 淡入，收起时标签延迟 200 ms 恢复。
- 两个组件已接入注册入口、React JSX 类型及 `src/stage.ts`。共用舞台的 WebGL2 上下文，默认无染色，文字下方背景模糊 3.5 px。保持 Step 8 的透明材质方向，光学效果继续用 WebGL2。
- `step-14.html`、`demo/gallery.js` 和 `demo/gallery.css` 提供相册示例。页面转场目前只在示例内实现。2D Canvas 合成两张照片作为动态背景，WebGL2 负责移动边缘的折射。已接入首页菜单和离线构建。
- 本机参考仓库为 `.local/bilal-ref`（`eb79ea7`）和 `.local/kyant0-ref`（`28df770`）。重点对照前者 `src/components/liquid-glass/` 下的 `glass-carousel.tsx`、`glass-accordion.tsx` 和 `glass-sweep.ts`。换设备后先确认路径。

#### 已验证的范围

- `node --test tests/gallery.test.mjs` 已通过 5 项，覆盖手风琴焦点与切换、轮播拖动和取消、RTL 与子项变化、展开中途反向收起、离线触摸滑动后进入详情再返回。离线自动化用例开启了减少动态效果。
- Chromium 桌面和 WebKit 窄屏做过模拟触摸、正常动效、横屏和返回检查。返回后索引和焦点保留，检查时 WebGL 未报错。截图只保存在本机 `.local/step14/`。尚未在 iPhone 真机验证，软件渲染截图不能证明实际帧率。

## 下一次开始位置

先收尾 Step 14，按以下顺序处理。

1. **修复转场中残留的空玻璃条。** 关闭减少动态效果，从第二张「日暮群峰」进入详情，观察约 150–300 ms 的底部页码区。本机 `webkit-turn.png` 里箭头和圆点已消失，玻璃底仍在。检查 `demo/gallery.js` 中 `sweep()` 的淡出和页面切换时机，以及舞台读取表面可见性的逻辑。正反两个方向都要逐帧检查，确保玻璃与内容同步退出。
2. **补转场中断和快速返回。** 检查 `turning` 期间点返回或按 Escape 是否丢失操作，防止退场页面仍接受键盘和触摸。覆盖中途改尺寸、减少动态效果、无 WebGL2 和返回后焦点恢复。检查返回时依赖隐藏轮播的 `data-painted` 判断是否可靠。
3. **补轮播键盘与触摸回归。** 重点测聚焦照片按 Enter 时，键盘合成的点击是否因 `clientX = 0` 误选左侧照片。检查照片聚焦后的方向键、相邻照片点击、触摸取消、松手后是否误开详情或残留焦点框。照片的图片替代文本和可见标题会重复读出，需去重。验证下载 JPEG 的文件名和实际内容。
4. **检查动画性能与收起细节。** 当前约 640 ms 的转场每帧重绘并上传动态背景，先测绘制与上传耗时，再决定优化方式。检查手风琴快速反向、动画完全结束后的尺寸、文字阴影和玻璃边界。
5. **补文档并完成全量验证。** 更新 `README.md` 的示例入口、离线页数量及两组件的 API 和用法。补正常动效的端到端测试。依次运行 `npm test` 和 `npm run test:frameworks`，核实 JSX、Vue、React、Next.js。Step 14 暂停时尚未跑完这两套完整验证，之前的 105 项结果仅对应 Step 13。
