# WebLiquidGlass 后续计划

## 当前状态

- Step 1–9 已完成基础液态玻璃渲染、交互动画、相邻玻璃融合、按钮、开关、滑块、分段选择器、Tab Bar 和相册示例。
- Step 10 已接入原生表单并增加 `liquid-checkbox`。Switch、Slider、Segmented 和 Checkbox 支持 `name`、`form`、禁用和 `form.reset()`。首次连接时记录初始状态，程序赋值和重置不触发 `input` 或 `change`。Tab Bar 保持独立。
- `step-10.html` 可预览同名字段和禁用控件的实际提交结果。HTML、Vue、React、Next.js 示例已同步。运行 `npm test` 和 `npm run test:frameworks` 验证。
- 两个参考仓库均以项目根目录为基准，优先对照本地源码。`.local/` 已被 Git 忽略，换设备后需单独确认。
  - `.local/kyant0-ref/` 对应 `Kyant0/AndroidLiquidGlass`。
  - `.local/bilal-ref/` 对应 `bilalgursen/liquid-glass`。
- Tab Bar 已按 iOS 实机录屏继续收敛到 WebGL2。移动和长按使用独立的宽高膨胀，标签纹理固定在 Tab 条坐标系内，由 Shader 连续放大、折射和色散。没有引入 SVG Filter 或 `backdrop-filter`。

## 后续顺序

### Step 11  分层背景和动态场景

- 增加按需刷新的动态 Canvas 背景能力。
- 区分背景变化、镜片尺寸变化和周围环境变化，支持局部轨道与滑块背景层。
- 补充离屏可见性处理，保留现有 Image、Video、Canvas 背景接口。
- 验收重点是动态场景刷新效率和现有静态背景兼容性。

### Step 12  复合表面和浮层

- 按 Card、Popover、Select、Dialog、Menu 的顺序扩展组件。
- 处理定位、滚动、窗口缩放、RTL、焦点返回、Escape、外部点击和模态语义。
- 为 WebGL2 不可用场景提供降级样式。

### Step 13  异步业务交互

- 增加 Slide to Confirm、Async Action Button 和 Toast。
- 再评估 Accordion、Carousel 与页面级转场示例。

## 下一次开始位置

Step 11 的动态背景和本次 Tab WebGL2 还原已完成验证。下一次从 Step 12 开始，按 Card、Popover、Select、Dialog、Menu 的顺序扩展复合表面与浮层，并继续保留 WebGL2 硬要求。
