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

## 下一次开始位置

下一步评估 Accordion、Carousel 和页面级转场示例。继续使用 WebGL2 实现光学效果，对照本地参考仓库并检查触摸、键盘和释放后的状态。
