# Liquid Glass Elements

零运行时依赖的 TypeScript Web Components。三个标签共享一套玻璃表面，能在同一页面独立调节。视觉参考 [AndroidLiquidGlass](https://github.com/Kyant0/AndroidLiquidGlass)（Apache-2.0）。位移图和组件代码独立编写，没有使用 AGPL 项目代码。

## 本地体验

使用 Node.js 22.13+ 或 24。项目根目录运行以下命令。

~~~sh
npm ci
npm run dev
~~~

开发命令会先构建库，再启动 Vite。修改库源码后需重新构建。运行 `npm run build` 后，也可以直接双击 [index.html](index.html) 离线调参或打开 [条纹对照页](examples/html/index.html)。建议用桌面 Chrome 或 Edge 选择网格背景，把模糊度调到 0–2，拖动容器并切换折射强度，观察边缘线条。

## 普通 HTML

复制 `dist/liquid-glass.iife.js` 即可。让背景图案位于容器后方。用普通 CSS 控制尺寸、布局、内边距和文字。

~~~html
<script defer src="./dist/liquid-glass.iife.js"></script>
<style>
  body { background:repeating-linear-gradient(45deg,#15548e 0 18px,#378fbe 18px 36px); padding:5vw; color:white }
  liquid-glass { max-width:360px; padding:32px }
</style>
<liquid-glass radius="36" strength="24" blur="2">
  <h2>通知</h2>
  <liquid-switch checked aria-label="通知"></liquid-switch>
  <liquid-button>保存</liquid-button>
</liquid-glass>
~~~

## npm 和框架

库在本地打包。运行 `npm pack` 生成安装包，再在消费项目中执行 `npm install /path/to/liquid-glass-elements-0.1.0.tgz`。普通 ESM 用 `import 'liquid-glass-elements'`。浏览器加载后自动注册，也可显式调用导出的 `defineLiquidGlass()`。服务端导入和调用均安全，注册在浏览器中进行。

仓库中的示例通过 `file:../..` 引用本地构建。先在根目录执行 `npm run build`，然后进入任一示例目录执行 `npm install` 和 `npm run dev`。

| 框架 | 关键配置 | 可运行示例 |
| --- | --- | --- |
| Vue 3 | 在入口导入库，在 [Vue 插件配置](examples/vue/vite.config.ts) 中设置 `isCustomElement: tag => tag.startsWith('liquid-')` | [App.vue](examples/vue/App.vue) |
| React 19 | `import 'liquid-glass-elements/react'` 同时加载 ESM 和 React JSX 声明。使用 `onInput` 读取开关状态 | [App.tsx](examples/react/App.tsx) |
| Next.js 16 | App Router 的客户端组件加 `'use client'` 并导入同一 React 入口，保留服务端预渲染 | [page.tsx](examples/next/app/page.tsx) |

TS 推荐 `moduleResolution: "bundler"` 或 NodeNext。根入口提供 HTMLElementTagNameMap 和三个元素接口，无需 React 类型。React 入口由项目已有的 React 类型提供 JSX 支持。Vue 和 React 请用 `blur-amount`，避免框架将 `blur` 写入原生 `HTMLElement.blur()` 方法。

## 属性和事件

| 属性 | 默认值 | 说明 |
| --- | --- | --- |
| `radius` | 容器 32，按钮和开关 999 | 圆角半径，实际值受短边一半限制 |
| `strength` | 容器 24，按钮和开关 8 | 位移强度 0–100，0 关闭折射，保留模糊 |
| `blur` 或 `blur-amount` | 4 | 模糊半径 0–64，后者优先 |
| `disabled` | 关闭 | 按钮和开关的布尔属性 |
| `checked` | 关闭 | 开关的布尔属性，可读写同名 JS 属性 |

数值以像素计，传入数字，不带单位。HTML 布尔属性通过移除关闭。用 `el.setAttribute('strength', '12')` 更新参数。按钮内部为原生 `type="button"`，支持键盘和点击。开关需要 `aria-label`，用户切换时依次派发冒泡的 `input` 和 `change`。读取 `event.target.checked`。程序赋值不触发事件。

容器通过默认插槽保留任意 HTML 内容和事件。圆角作用于玻璃表面，内容可溢出。可设置 `--glass-tint`、`--glass-shadow`、`--switch-on` 和 `--switch-off`，也可用 `::part(surface)` 调整玻璃层。

## 折射与兼容性

- 每个实例在自己的 Shadow DOM 中使用 SVG 滤镜。Canvas 根据圆角矩形的距离和法线生成位移图，红绿通道分别表示横纵位移。背景通过 `backdrop-filter` 和 `feDisplacementMap` 处理，内容层不参与滤镜。
- ResizeObserver 监听玻璃层尺寸，属性变化按动画帧合并。只在尺寸或圆角改变时重建位移图，最长边限制为 1024 像素。移除元素会断开观察并取消待处理帧。
- 部分浏览器接受 URL 语法却无法对背景执行 SVG 滤镜。当前保守地对 Chromium 标识和滤镜 API 同时检查。其余浏览器使用普通背景模糊。缺少背景模糊时仍显示半透明底色和高光。容器的 `refracting` 指示是否启用了 SVG 路径。严格 CSP 环境需要允许内联组件样式和 `img-src data:`。
- Windows Playwright WebKit 的截图不呈现原生背景模糊，测试在该引擎上检查降级样式，在 Chromium 上对照折射和降级时的像素。

~~~sh
npx playwright install chromium webkit
npm test
~~~

演示照片仅用于本地示例，未打入组件包。[Unsplash 许可](https://unsplash.com/license) · [山湖](https://images.unsplash.com/photo-1501785888041-af3ef285b470) · [日暮](https://images.unsplash.com/photo-1506905925346-21bda4d32df4) · [极光](https://images.unsplash.com/photo-1531366936337-7c912a4589a7) · [山丘](https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05)
