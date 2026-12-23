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

### Step 14  轮播、手风琴与照片详情转场（2026-12-21 完成浏览器验证）

运行 `npm run build` 后打开 `offline/step-14.html`。开发环境可直接访问 `/step-14.html`。左右拖动轮播，点中间照片进入详情，切换「画面手记」和「照片信息」，然后返回影集。返回后应保留照片位置和焦点。

#### 已实现

- `src/carousel.ts` 提供 `liquid-carousel`，支持 `index`、`previous()`、`next()`、`change`、RTL、拖动、取消和松手回弹。横向移动 6 px 后接管拖动，相邻照片缩至 90% 并降低到 50% 不透明度。已修正从照片接管触摸时误判为取消的问题。
- `src/accordion.ts` 提供 `liquid-accordion` 和 `liquid-accordion-item`。一次展开一项，支持禁用、方向键、Home、End 和 Escape。默认胶囊高 56 px、圆角 28 px，宽高同步变化 450 ms。正文延迟 150 ms 从下方 16 px 淡入，收起时标签延迟 200 ms 恢复。
- 两个组件已接入注册入口、React JSX 类型及 `src/stage.ts`。共用舞台的 WebGL2 上下文，默认无染色，文字下方背景模糊 3.5 px。保持 Step 8 的透明材质方向，光学效果继续用 WebGL2。
- `step-14.html`、`demo/gallery.js` 和 `demo/gallery.css` 提供相册示例。页面转场目前只在示例内实现。舞台直接使用照片作为背景纹理，WebGL2 负责移动边缘的折射。已接入首页菜单和离线构建。
- 本机参考仓库为 `.local/bilal-ref`（`eb79ea7`）和 `.local/kyant0-ref`（`28df770`）。重点对照前者 `src/components/liquid-glass/` 下的 `glass-carousel.tsx`、`glass-accordion.tsx` 和 `glass-sweep.ts`。换设备后先确认路径。

#### 2026-12-21 收尾

- 修复了进出详情时空玻璃条滞留的问题。此前标签约 155 ms 淡出，玻璃仍显示到约 320 ms。现在玻璃与控件一起淡出，原图留在舞台背景，目标图沿 WebGL2 折射边缘展开。退出 155 ms、扫过 360 ms、进入 200 ms。转场逻辑仅用于本示例。
- 取消每帧的 2D Canvas 合成与整图重传。以「日暮群峰」为例，回归测试中原来进入详情时上传了 13 次场景图，改后进入和返回各上传 1 次。选择与封面相同的照片时复用已有纹理。用同一帧的镜片位置确定照片分界，检查正反两个方向的 30%、50%、70% 进度，偏差小于 1 CSS px。
- 进入途中按 Escape 可取消，详情出现后可立即返回。离场页面暂停交互，尺寸变化或启用减少动态效果时结束扫动。无 WebGL2 时直接切换。返回时保留照片索引和焦点。
- 修复轮播切换后键盘焦点丢失、方向键抢占文本输入的问题。覆盖连续方向键再按 Enter、点击相邻照片、触摸取消和滑动释放。下载测试逐字节比对内置 JPEG。
- 对照本地参考库的胶囊动画，手风琴中途反向按已经走过的距离缩短时间，收起后恢复自然布局。README 已补充使用示例和事件语义。

#### 已验证的范围

- `npm test` 通过 126 项测试及 JSX 类型检查，其中 `tests/gallery.test.mjs` 有 21 项。`npm run test:frameworks` 通过 Vue、React、Next.js 现有示例的构建及 WebGL2 集成测试。新组件交互由独立浏览器用例覆盖。
- 在 Chromium 桌面和 WebKit 窄屏模拟触摸，检查了两个方向的转场中间帧、手风琴展开和收起、返回焦点及横屏。未观察到残留空玻璃或折射边界错位。截图在本机 `.local/step14/`，以 `new-*-fixed-*.png` 为本次转场截图。

Step 14 尚未在 iPhone 真机上确认触摸手感和帧率。取得真机录屏后，优先检查快速反向收起、进出详情和触摸松手后的焦点。

### Step 15  把照片转场做成可复用的舞台能力（2026-12-21 完成代码和自动化验证）

相册已有完整转场，但 `demo/gallery.js` 还要穿过 `shadowRoot` 查找画布、获取 WebGL2 上下文、逐帧修改裁切并手动派发 `liquid-slide`。其他页面要复用效果就得复制这些内部操作。下一步优先让同一个公开接口支持原生 HTML 相册和 React 场景切换。

#### 范围与分工

- 对照本地 `.local/bilal-ref/src/components/liquid-glass/glass-sweep.ts` 的 `sweepPage`，参考它分离页面更新与动画、处理重复触发和减少动态效果的方式。保留 Step 14 的透明折射和进退节奏，不引入彩色波带、DOM 截图、SVG 滤镜或额外的 WebGL2 上下文。
- 已在 `LiquidGlassStageElement` 上增加 `stage.sweepTo(image, options)`。第一版处理两张已加载静态图片或 Canvas 之间的左右转场。选项提供方向、进出场容器、切换回调和取消信号。舞台负责玻璃与容器同步淡出淡入、折射边缘、背景切换和清理。调用方管理选中项、焦点和 Escape 的优先级。
- 正常完成时只调用一次切换回调。切换前取消则恢复原图和原页面，不触发回调。切换后允许立即返回。转场期间重复点击不排队。减少动态效果或 WebGL2 不可用时直接切换。窗口改尺寸时结束扫动，组件卸载时释放动画和监听器。保留原有 `source` 和 `invalidate()` 用法。

#### 实施顺序与验收

1. **先测公开接口。** 在独立舞台中测试正向、返回、重复触发、取消和卸载。检查回调次数、最终背景、可交互页面，确保没有残留裁切或挂起的动画。
2. **迁移相册。** 在 `src/stage.ts` 的同一帧里计算照片分界和折射边缘。移除示例对内部画布和合成事件的依赖。沿用 `tests/gallery.test.mjs` 的中间帧检查，正反向在 30%、50%、70% 处偏差均小于 1 CSS px。正常单次切换只上传一次目标图，同图不重传。玻璃与文字同步消失，返回后恢复原照片和键盘焦点。
3. **验证第二个调用方。** 在 React 示例增加独立的双图切换场景，使用公开类型和 ref 调用，保留已有 Canvas 示例。扩展 `scripts/verify-frameworks.mjs`，实际触发切换和返回，检查 React 状态与背景一致。补充 README 的 HTML 和 React 用法。
4. **回归验证。** 依次运行 `npm test` 和 `npm run test:frameworks`。用 Chromium 桌面和 WebKit 窄屏模拟触摸检查快速返回、旋转、减少动态效果和无 WebGL2 降级。用浅色、深色和密集纹理背景复查透明度、文字可读性和阴影边界。

#### 2026-12-21 实施结果

- `sweepTo()` 公共接口已加入舞台。组件内部在同一 WebGL2 舞台帧里计算折射边缘和照片分界，目标纹理最多上传一次，同图不重传。组件处理重叠调用、AbortSignal 中止、尺寸变化、卸载、减少动态效果和无 WebGL2 直接切换。
- 相册已移除对 `shadowRoot`、内部 WebGL2 上下文和手动 `liquid-slide` 事件的依赖。React 示例新增第二个双场景舞台，使用同一公开接口切换两个 Canvas 背景。
- `tests/sweep.test.mjs` 覆盖正常提交、返回、中止、卸载、重复调用、同图转场和减少动态效果。相册回归仍检查正反向折射边界、目标上传次数、焦点恢复和无 WebGL2 降级。
- `npm test` 通过 135 项测试及 JSX 类型检查。Vue、React、Next.js 的 `npm run test:frameworks` 均通过 WebGL2 集成验证。

### Step 15 真机待验

取得真实设备后，优先确认 iPhone 上的触摸松手、快速反向收起、进出详情和帧率。桌面 Chromium、WebKit 模拟触摸及三套框架集成已有自动化记录，不能替代真机手感验证。

## 2026-12-21 组件对齐路线

以 bilalgursen/liquid-glass 的 eb79ea7 为交互参考。保留 Web Components、每个舞台共用一个 WebGL2 上下文、Step 8 的透明材质和无 WebGL2 时的原生操作。按阶段交付，优先让新能力复用在已有场景。真机检查与开发并行，模拟触摸和软件渲染的数据单独记录。

| 阶段 | 目标与演示 | 验收要点 |
| --- | --- | --- |
| 16 | 用壁纸导出页对齐 Select、Popover、Menu | 拉伸断开、原位变形、定向生长，关闭可中途反向 |
| 17 | 图片工具栏与 Button Group | 横竖布局、共享主体、分隔线、分离式下拉、图标文字展开与方向键 |
| 18 | 登录表单与 Input | 清除水滴、密码切换、校验、中文输入法、提交和重置 |
| 19 | 相册搜索 | 分类水滴、结果面板、补全、异步取消、键盘选中后转场 |
| 20 | 控制中心 | Badge 流动文字、Counter 数字滚动、Slider 刻度与读数、开关回弹、复选标记折射 |
| 21 | 收藏与文件导出 | 滑动轨道局部鼓起、进度条直接跟手、图标变化、按钮结果反馈，保留松手确认 |
| 22 | 通知中心 | Toaster 队列、堆叠展开、清除、Promise 和可选涟漪 |
| 23 | 滚轮与日期时间 | 惯性、吸附、越界阻尼、日期联动、键盘与表单 |
| 24 | 相册与详情 | 纵向轮播、触控板、播放进度、手风琴多开与紧贴布局、确认对话框 |
| 25 | 移动端操作 | Bottom Sheet 多段吸附、Dock 放大让位、FAB 分裂与收回 |
| 26 | 玻璃材质实验室 | 环境反射、局部受力、文字对比度、动效节奏和转场方向，测量开销 |
| 27 | 组件文档与示例 | 参数调节、复制可运行用法、离线包、HTML 和三套框架对照 |

### Step 16 实施计划

1. 先记录现有浮层的中间帧缺口。复用 Step 12 三个真实触发器，覆盖上翻、靠边、RTL 和原生按钮。
2. 以触发器和最终面板的实时矩形计算玻璃形状。Select 默认 stretch，连接收细后分离。Popover 默认 morph，由触发器轮廓展开。Menu 默认 grow，沿弹出方向先移动再扩展。可用 opening 覆盖。Dialog 保留原生模态行为。
3. 动画中的玻璃、高光和折射共用一个形状。面板内容保留在 DOM 中，打开时渐显，关闭时先退出。反向开合从当前进度继续。保证最终位置、焦点、表单事件和外部关闭行为，减少动态效果时直接切换。
4. 更新 JSX 与使用文档，验证离线示例、窄屏触摸、快速开合、卸载及降级。检查动画结束后停止重绘，运行 npm test 和 npm run test:frameworks。将实测结果和待办记录在下方。

### Step 16 实施结果（2026-12-21）

- 已接入现有壁纸导出页。构建后打开 `offline/step-12.html`，依次操作「画面比例」「导出说明」「切换风景」查看 stretch、morph、grow。通过 `opening` 选择其他模式，保持原有定位与表单接口。
- `src/popup-motion.ts` 以可反向播放的时间线驱动浮层。拉伸时舞台将触发器、连接处和面板写入同一张形状纹理。内容按当前玻璃边缘裁切，文字和焦点由 DOM 负责。修复逐帧检查发现的菜单文字越界、旧动画重播和背景中途移除时内容透明的问题。
- `npm test` 通过 145 项测试和 JSX 类型检查。新增 10 项浮层用例。`npm run test:frameworks` 通过 Vue、React、Next.js 现有示例的 WebGL2 集成检查。三种动效的中间帧由独立浏览器用例检查。
- 检查了 Chromium 1280px、320px 和 WebKit 390px 的中间帧。两种浏览器均模拟触摸切图、关闭说明、选择比例、旋转到 844 × 390 和 Escape 关闭。静止后连续 10 帧没有额外 WebGL 绘制。本机截图和日志在 `.local/step16/`，未进行 iPhone 真机测试。
- 根据操作反馈将浮层打开时长缩短为 `stretch 360ms`、`morph 320ms`、`grow 320ms`。关闭时从当前进度以 1.4 倍速反向播放，从完全展开到关闭分别约需 257ms、229ms、229ms。通过 `animation.finished` 和 `getTiming().duration` 验证了三种动效的打开时长。重新检查了 Chromium 390px 中间帧，玻璃轮廓与内容仍保持同步。

### Step 17 图片编辑工具栏及菜单（2026-12-22 完成浏览器验证）

- 打开 `offline/step-17.html`。横向编辑和纵向缩放共用 `liquid-button-group`，每组绘制一块玻璃。支持分隔线、局部按压高光、图标文字展开、单个 Tab 停靠点、方向键和禁用跳过。右上角主按钮导出当前裁切，箭头选择 JPG 或 PNG。切换照片会清空编辑历史。
- 「更多编辑」展示危险操作、普通命令、分隔线、辅助线图标横排和「切换照片」子菜单。辅助线仅供预览。子菜单复用 `liquid-menu`，桌面按父行对齐，空间不足时翻边，窄屏原位切换并提供返回行。支持悬停、斜向移入、触摸、RTL、逐级 Escape 和焦点返回。子菜单展开时可用 1–4 选图。
- `liquid-select` 和 `liquid-menu` 共用单个滑动高亮，选中项在左侧显示对勾。对照本地 bilalgursen/liquid-glass 的 `glass-popup.tsx` 调整了 `stretch`。收起时文字在前 70 ms 退出，玻璃沿原路径收回，按钮接住后回弹，可中途反向。可在 `offline/step-12.html` 的「画面比例」和 Step 17 的格式下拉分别测试向上和向下的动效。示例文字统一减轻为单层阴影，保留玻璃自身的光学效果。
- 最终构建通过 182 项测试和 JSX 类型检查。Vue、React、Next.js 现有示例的 WebGL2 集成测试通过。新增交互由 `tests/button-group.test.mjs` 和 `tests/surfaces.test.mjs` 覆盖。Chromium、WebKit 各对两个方向重复开合三次，12 次均为 8 CSS px 间距，右边缘对齐。另已检查 320 px、390 px 模拟触摸和 844 × 390 横屏。截图和日志保存在本机 `.local/step17/`，尚未在 iPhone 真机验证。

### Step 18 登录表单与 Input（2026-12-22 完成浏览器验证）

- 打开 `offline/step-18.html`。可切换四张照片，尝试空表单提交、中文账号、密码显示与隐藏、清除和重置。请使用虚构数据。页面仅在本地校验，成功后清空字段并恢复密码遮挡，不发送或保存凭据。
- `liquid-input` 包裹一个原生 `input`，保留标签、光标、选区、中文组合输入、浏览器约束校验、回车提交和表单重置。支持 `sm`、`md`、`lg`、首尾插槽、RTL、禁用、只读和可本地化的操作按钮。用组件的 `.value` 静默赋值，`.clear()` 允许通过 `beforeinput` 取消。已补充 TypeScript 和 React JSX 声明。
- 对照本地 Bilal 的 `glass-input.tsx`、`glass-layer.tsx` 和 Kyant 的 `InteractiveHighlight.kt`。输入框复用舞台上已有的水滴融合渲染，按下时在接触点亮起，光标定位时主体保持不动。组合输入结束后再为清除水滴让出空间，按钮出现前不会挡住密码切换。校验失败时短促横向轻摇，减少动态效果时直接切换。无 WebGL2 时保留原生编辑和按钮操作。
- `tests/input.test.mjs` 新增 10 项测试。首轮全量测试有两项旧用例跨浏览器调用读取短暂动画状态时失败。浮层测试改为等打开完成，在发起关闭的同一段代码中检查状态。照片转场测试在发现动画的同一帧推进时间。保留原有断言和组件时长。最终 `npm test` 通过 192 项测试和 JSX 类型检查，`npm run test:frameworks` 通过 Vue、React、Next.js 现有示例的 WebGL2 集成验证。
- Chromium 1366 × 820、320 × 568 和 WebKit 1024 × 768、390 × 844 均检查了明暗背景、校验、切换密码、清除、重置、提交和返回焦点。两种浏览器均检查了模拟触摸和 844 × 390 横屏。在 Chromium 按 60 Hz 推进舞台帧，48 px 高的输入框分离后为按钮和间距让出 60 px，收起恢复原宽，静止后停止请求动画帧。截图与日志在本机 `.local/step18/`。中文组合输入通过 Chromium 调试协议模拟，尚未在 iPhone 真机或系统输入法上验证。

### Step 19 相册搜索（2026-12-22 完成浏览器验证）

- 开发服务打开 `/step-19.html`，也可以直接打开 `offline/step-19.html`。空框悬停或聚焦半秒可见山景、湖泊、夜空、手记四个分类。输入「山」查看跨分类结果，或输入「晨」按 Tab 补全，再按 Enter 进入照片。Esc 可中断进入动画或从详情返回。搜索入口恢复查询、分类和输入焦点，缩略图入口恢复原按钮焦点。
- `liquid-search` 复用 Step 18 的原生输入框。支持本地关键词、多个异步来源、分类筛选、行内补全、禁用项、空状态和失败提示。中文组合输入提交后再查，换词、切换分类、失焦和卸载时取消旧请求。异步结果插入时保留已操作的高亮、按下的行和分类焦点。示例用四张本地照片和延迟 180 ms 的本地手记演示异步合并，不依赖网络。
- 对照本地 Bilal 的 `glass-search.tsx`、`glass-layer.tsx` 和 `engine.ts`。空框末端依次分离 2–4 个 48 px 水滴，间距 8 px，给输入区保留至少 120 px。输入时先回收水滴，再从同一块玻璃展开列表。重新输入、清空和异步更新沿当前弹簧状态继续，键鼠共用一条滑动高亮。窄屏提示溢出时滚动，减少动态效果时静止。无 WebGL2 时仍可筛选、补全、选图和返回。
- 复用 Step 15 的 `sweepTo()` 和舞台的单一 WebGL2 上下文。开发页直接导入源码，避免运行中的 Vite 缓存旧版打包文件。离线构建内联脚本、样式与四张照片。README、入口菜单、TypeScript 和 React JSX 已同步。
- `tests/search.test.mjs` 新增 11 项。`npm test` 通过 208 项及 JSX 类型检查，`npm run test:frameworks` 通过 Vue、React、Next.js 现有示例的 WebGL2 集成检查。Chromium 和 WebKit 均检查了 1366 × 820、390 × 844、320 × 568 和 844 × 390 下的搜索、触摸或键盘选图和返回。Chromium 还检查了水滴和面板的中间帧、RTL、停稳后连续 10 帧无额外绘制及无 WebGL2 的触摸流程。日志与截图在本机 `.local/step19/`。中文组合输入使用 Chromium 调试协议模拟，尚未在 iPhone 或系统输入法上实测。

### Step 20 控制中心（2026-12-22 完成浏览器验证）

- 打开 `/step-20.html` 或 `offline/step-20.html`。四张相册照片默认每 15 秒切换。可以暂停、续播、切图、调节间隔和亮度、隐藏标题或取消循环。关闭循环后，最后一张放映结束时停留在原图，再打开开关从头开始。页面在后台时保留剩余时间，系统开启减少动态效果时默认暂停。
- 对照本地 Bilal 的 `glass-badge.tsx`、`glass-counter.tsx` 和 `controls` 目录下的滑杆、开关与复选框，以及 Kyant 的 `LiquidToggle.kt`。`liquid-badge` 在舞台上移动缓存的文字带，悬停加速，离屏停止。`liquid-counter` 按数位滚动，支持本地化格式、途中反向和减少动态效果。读屏器只读取一份完整文本。
- `liquid-slider` 用 `ticks` 设置等分刻度，用 `show-value` 在右上角显示滚动读数，RTL 时读数移至左侧。刻度不改变步长。`liquid-switch` 拖动时跟手，松开后的回弹由 `knob-bounce` 调节。`liquid-checkbox` 用玻璃折射路径绘制两段勾线，保留 SVG 降级。首页菜单、离线打包、README、TypeScript 和 React JSX 已同步。
- 修复嵌套按钮取色和小圆周断边。`liquid-card`、`liquid-glass` 内未融合的 `liquid-button` 取样已经画好的玻璃，默认叠一层深色，支持显式指定 `tint`。控制中心的重置按钮在四张照片上均比周围面板深。对不透明面板替换底图，按钮及边缘像素保持不变。以 1、1.5、2 倍像素比检查了圆周的 36 个方向。
- Chromium 和 WebKit 已检查 1366 × 820、768 × 1024、390 × 844、320 × 568、844 × 390 和 660 × 375，覆盖模拟触摸、键盘、快速往返拖动、减少动态效果和无 WebGL2 降级。截图与日志在本机 `.local/step20/`，尚未在 iPhone 真机验证。
- `tests/center.test.mjs` 新增 12 项，覆盖文字单次显示与居中、纹理复用、离屏停绘、数字反向、滑杆表单值、开关过冲、标记折射、按钮叠色和离线放映。`npm test` 通过 220 项及 JSX 类型检查。`npm run test:frameworks` 通过 Vue、React、Next.js 现有示例的 WebGL2 集成检查。

### Step 21 收藏与文件导出（2026-12-23 完成浏览器验证）

- 打开 `/step-21.html` 或 `offline/step-21.html`。四张本地照片支持按当前照片收藏和移除收藏，设置保存在浏览器本地。文件格式支持 JPEG、PNG，尺寸支持原始、1600 px 和 1080 px 长边。原始尺寸 JPEG 直接下载原图，其他组合在本地 canvas 编码。
- `liquid-slide-confirm` 仍需滑到阈值后松手确认。拖动时滑块直接跟随指针，蓝色进度条保持等高，快速回拖和松手归位时与滑块同步。成功后箭头变成对勾，滑块轻弹，重置时先展开轨道再滑回。`liquid-action-button` 成功时玻璃与标签同步轻弹，失败时显示重试图标。
- WebGL2 在滑块附近局部抬起轨道边缘，高光、折射和阴影随轮廓移动。减少动态效果时直接归位。无法创建 WebGL2 上下文时仍可操作。切换照片或更改导出设置会取消旧的下载请求。
- 新增 `tests/export.test.mjs`，覆盖轨道局部鼓起、首帧跟手、填充高度、反向拖动、松手确认、RTL、减少动态、异步按钮结果、收藏持久化、尺寸导出、过期操作、触摸、无 WebGL 和无存储降级。
- Chromium 和 WebKit 已检查 1366 × 820、390 × 844、320 × 568、844 × 390、768 × 1024、660 × 375 和 568 × 320，覆盖模拟触摸、切图、收藏、拖动和下载。修复后在 WebKit 模拟 WebGL2 不可用，390、320 和 300 px 下均无横向溢出，「取消收藏」完整显示。未进行 iPhone 真机检查。
- `npm test` 通过 230 项及 JSX 类型检查。`npm run test:frameworks` 通过 Vue、React、Next.js 集成检查。最后调整填充同步和窄屏布局后重新构建，`tests/export.test.mjs` 和 `tests/async.test.mjs` 共 27 项通过。

### Step 22 通知中心（2026-12-23 完成浏览器验证）

- 演示优先用 Magpie Artifacts 发布自包含的 `offline/step-22.html`。打开后点按堆叠展开三条推荐，点「查看」切换到通知中的照片。「提取色板」读取当前原图并在同一条通知中显示五种颜色，「模拟失败」演示错误反馈。清空后可重新发送三条。
- `liquid-toaster` 管理独立队列，支持堆叠、滚动、逐条横滑关闭、清除全部、按钮操作、F6 和 Escape。被遮住或展开时暂停计时。异步结果更新原卡，关闭或移除后的结果忽略。涟漪只采样舞台提供的纹理，和玻璃共用一个 WebGL2 上下文。减少动态效果时不触发涟漪。
- Chromium 和 WebKit 检查了 1300 × 760、390 × 844、320 × 568、844 × 390、568 × 320 和 768 × 1024，覆盖模拟触摸、切图、列表滚动及清除。另在 Chromium 实际打开 Magpie 作品，验证玻璃绘制、展开、清除和色板生成。未做 iPhone 真机检查。
- 新增 9 项通知测试，覆盖计时、异步取消、快速开合、RTL、键盘、涟漪停绘和无 WebGL2 时的窄屏触摸。全量测试首轮通过 236/239，HTML 示例、Step 7 触摸和透明面板三项超时，单独复测均通过。JSX 类型和 Vue、React、Next.js 集成检查通过。
- 展开时收窄卡片投影，避免列表裁出矩形暗边。列表隐藏原生滚动条，横滑单条通知时宽度保持不变。补充 2 项回归测试，通知和异步控件共 28 项通过。Chromium、WebKit 独立复现页和 Magpie 演示 v2 已复查，覆盖长列表滚动、拖动回弹和横滑关闭。

### Step 23 滚轮与拍摄计划（2026-12-23）

- 在 Magpie Artifacts 或 `offline/step-23.html` 打开「拍摄计划」。滚动地点切换四张照片，用日期时间滚轮选择拍摄时间，或点「明早」「周末」「月底」。确认时先让两组滚轮落位，再读取表单。计划只在当前页面生效，刷新或重置后清空。
- `liquid-wheel` 使用 `liquid-option`，支持循环和动态选项。`liquid-date-reel` 提供日期、时间和日期时间三种模式，支持 12/24 小时制、分钟步长和起止范围。切换年月会校正月末和闰日。表单提交本地日期时间字符串，不做时区换算。
- 参考本地 Bilal 的 `glass-date-reel.tsx`。拖动时文字跟手，松开后按速度滑行并吸附，有限列表两端有阻尼。每列复用 9 个文字节点，共用一条 WebGL2 玻璃选中带。触控板细微移动直接跟手，鼠标整格滚动和键盘切换使用弹簧。支持减少动态效果、数字输入、RTL、只读、禁用、表单重置和 `.settle()`。外部赋值取消之前的滑动，防止旧值覆盖快捷设置。
- 全量首轮 248/251，照片详情快速返回、按钮悬停和 Select 聚焦三项单独复测通过。补充预设切换和模拟触摸用例后，`tests/reel.test.mjs` 的 12 项测试通过，覆盖快速确认、日期边界、表单、单舞台绘制和无背景时的操作。构建和 JSX 类型检查通过。Vue、React 示例的 WebGL2 集成检查通过，Next.js 示例首次等待拖动回弹超时，同一构建单独复测通过。
- Chromium 和 WebKit 检查了 1366 × 820、390 × 844、320 × 568、844 × 390、568 × 320 和 768 × 1024，覆盖模拟触摸、切图、预设、确认与重置。Magpie 实测后给小屏下方留出工具条空间。初次打开与重置时直接对齐明早 07:30。截图与日志在本机 `.local/step23/`，未做 iPhone 真机测试。

### Step 24 山野影集与详情（2026-12-23）

- 在 Magpie Artifacts 或 `offline/step-24.html` 打开「山野影集」。默认每 8 秒换图，可暂停、上下滑动或点击相邻照片。点当前照片进入大图，返回原位置。右侧手记、照片尺寸和实取的六色色带可以同时展开。移出照片需确认，仅影响本页。可以移空影集，再按原顺序恢复。
- 对照本地 Bilal 的 `glass-carousel.tsx`、`glass-accordion.tsx` 和 `glass-dialog-alert.tsx`。`liquid-carousel` 增加纵向排列、触控板滑动与播放进度。进度条和自动切图使用同一个动画计时，鼠标停在照片上、焦点进入照片、拖动、离屏和切后台时暂停。开启减少动态效果时默认暂停。两侧控件共用舞台的 WebGL2 上下文。
- `liquid-accordion` 支持 `multiple` 和 `variant="tiles"`。紧贴的两项共用直边，展开时相邻的玻璃边缘随间距同步变圆，WebGL2 分别读取上下圆角。`liquid-dialog.confirm()` 默认聚焦取消，忽略背景点击，明确点确认才返回真，Escape 和移除组件均返回假。保留 Step 14 横向轮播和单开行为。
- 全量首轮 258/259。Step 7 双倍像素比触摸取消在 SwiftShader 上等待超时，旧版和本次构建分别测得 5.48 秒和 5.25 秒。仅把该处等待上限从 4.5 秒改为 10 秒，原有坐标和表单断言保留，复测通过。增补用例后 `tests/album.test.mjs` 共 10 项通过。最终使用 `node --test --test-concurrency=2 tests/*.test.mjs` 限制浏览器并发，全量 263/263 通过，耗时约 4 分 20 秒，日志在 `.local/step24/final-regression.log`。`npm run test:types`、构建和 Vue、React、Next.js 现有示例集成检查通过。
- Chromium、WebKit 和 Magpie 演示检查了桌面、平板、390 和 320 px 竖屏、844 和 568 px 横屏，覆盖模拟触摸、查看大图、确认和恢复。另有模拟无 WebGL2 时的清空与恢复测试。截图与日志在本机 `.local/step24/`，未做 iPhone 真机或物理触控板测试。

#### Step 24 控件微动效复查（2026-12-23）

- 用户指出纵向轮播两条玻璃控件轨道缺少动画细节。确认轨道、页码和播放按钮由 liquid-carousel 渲染，演示页面只决定位置和大小，缺口在组件。
- 组件现在为轨道内控件提供低对比玻璃 hover 罩、按压收缩和松开弹回。非当前页码 hover 时轻微提亮，选中进度条改变长短时带轻弹的连续过渡。播放与暂停保留两组路径，交叉变形且可打断，读屏标签仍随语义即时更新。
- Hover 仅对精细指针显示，触屏继续获得按压反馈。减少动态效果时没有装饰动画。
- tests/album.test.mjs 新增轨道 hover、按压回弹、页码和播放图标的回归覆盖。最终构建、264/264 项测试、JSX 类型检查和 git diff --check 均通过。Chromium 检查并保存了静止、hover、播放状态截图至 .local/step24/。Magpie 已更新为 v3。该局部调整只改了轮播 shadow DOM 的内部呈现。

## 下一次开始位置

Step 25 继续移动端操作，覆盖 Bottom Sheet 多段吸附、Dock 放大让位、FAB 分裂与收回。
