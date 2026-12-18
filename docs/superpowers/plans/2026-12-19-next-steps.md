# WebLiquidGlass 后续计划

## 当前状态

- 当前项目已完成 Step 1–9，包含基础液态玻璃渲染、交互动画、相邻玻璃融合、按钮、开关、滑块、分段选择器、Tab Bar 和相册示例。
- 两个参考仓库已保存到本地，后续优先使用本地源码进行对照。
  - `C:\AppData\Tools\MyCode\AnyCode\WebLiquidGlass-refs\AndroidLiquidGlass`
  - `C:\AppData\Tools\MyCode\AnyCode\WebLiquidGlass-refs\liquid-glass`

## 后续顺序

### Step 10  表单契约和 Checkbox

- 为 Switch、Slider、Segmented 增加 `name`、`form`、初始值和 `form.reset()` 支持。
- 让禁用控件跳过表单提交，保持现有事件、键盘、RTL、触摸取消和减少动画行为。
- 增加 `liquid-checkbox`，同步补充 HTML、Vue、React、Next.js 示例和测试。
- 验收重点是原生表单提交、重置、禁用状态和程序赋值行为。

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

换设备后从 Step 10 开始，先梳理当前控件的状态同步和表单关联方式，再逐项实现、补测试并同步四套示例。

本次只记录后续计划，具体实现留到下一次继续。
