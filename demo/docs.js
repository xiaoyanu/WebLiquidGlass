const $ = (s) => document.querySelector(s),
  $$ = (s) => Array.from(document.querySelectorAll(s))
if (!getComputedStyle(document.documentElement).getPropertyValue('--background').trim())
  document.body.classList.add('standalone')
else {
  $('#theme').hidden = true
  if (matchMedia('(prefers-color-scheme:dark)').matches)
    document.documentElement.setAttribute('data-dark', '')
}
const paths = {
  dropdownMenu: 'M3 4h18v6H3zM7 15h10M7 20h6M16 6.5l1 1 1-1',
  lens: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M16 16l5 5M8 11h6',
  swap: 'M3 8h17l-4-4M21 16H4l4 4',
  reveal: 'M7 6h10a6 6 0 0 1 0 12H7A6 6 0 0 1 7 6M8 10v4m4-2h5',
  menu: 'M3 5h18M3 12h18M3 19h18',
  moon: 'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  guide: 'M3 4q5-2 9 1 4-3 9-1v15q-5-2-9 1-4-3-9-1ZM12 5v15',
  glass: 'M12 2 1 8l11 6 11-6ZM2 12l10 6 10-6M2 16l10 6 10-6',
  button: 'M8 6h8a6 6 0 0 1 0 12H8A6 6 0 1 1 8 6M9 12h6',
  switch: 'M8 6h8a6 6 0 0 1 0 12H8A6 6 0 1 1 8 6M18 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  checkbox: 'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3M7 12l3 3 7-7',
  slider:
    'M3 7h7m5 0h6M3 17h3m5 0h10M15 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M11 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  stage: 'M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6M16 8h.1',
  actionButton: 'M13 2 5 14h6l-1 8 9-13h-7z',
  buttonGroup: 'M7 6h10a6 6 0 0 1 0 12H7A6 6 0 0 1 7 6M9 6v12M15 6v12',
  segmented: 'M7 6h10a6 6 0 1 1 0 12H7A6 6 0 1 1 7 6M9 9v6M15 9v6',
  segment: 'M8 6h8a6 6 0 0 1 0 12H8A6 6 0 0 1 8 6M8 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  tabBar: 'M3 5h18v14H3zM3 14h18M9 14v5M15 14v5',
  tab: 'M3 18V6h9l3 4h6v8z',
  input: 'M8 6H3v12h5m8 0h5V6h-5M10 4h4m-2 0v16m-2 0h4',
  select: 'M3 5h18v14H3zM7 12h3m4-1 2 2 2-2',
  option: 'M3 6h18M3 12h9M3 18h9m3-5 2 2 4-5',
  card: 'M3 5h18v14H3zM3 10h18M6 14h5',
  popover: 'M3 4h18v13h-6l-3 4-3-4H3zM7 9h10M7 13h5',
  dialog: 'M3 4h18v16H3zM3 9h18M14 16h4',
  badge: 'M4 7v13h14v-8M15 3h4a3 3 0 1 1 0 6h-4a3 3 0 1 1 0-6',
  counter: 'M10 3 6 21M18 3l-4 18M4 9h17M3 15h17',
  toast: 'M3 7h18v10H3zM7 12h.1M11 12h6',
  toaster: 'M3 4h18v10H3zM5 17h14M7 20h10',
  slideConfirm: 'M8 6h8a6 6 0 1 1 0 12H8A6 6 0 1 1 8 6M8 12h8m-3-3 3 3-3 3',
  wheel: 'M3 9h18v6H3zM8 5h8M8 19h8',
  dateReel: 'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',
  carousel: 'M6 5h12v14H6zM2 8v8M22 8v8',
  accordion: 'M3 4h18v6H3zM3 14h18v6H3z',
  accordionItem: 'M3 6h18v12H3zM6 12h5m6-2v4m-2-2h4',
  sheet: 'M3 9h18v12H3zM9 13h6M6 5h12',
  dock: 'M3 7h18v10H3zM7 12h.1M12 12h.1M17 12h.1',
  fab: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12h8M12 8v8',
  right: 'm9 6 6 6-6 6',
  code: 'm7 6-6 6 6 6m10-12 6 6-6 6M14 3l-4 18',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  copy: 'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM15 5q0-2-2-2H5Q3 3 3 5v8q0 2 2 2',
  down: 'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
}
const icon = (n) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[n] +
  '"/></svg>'
$$('[data-icon]').forEach((e) => e.insertAdjacentHTML('afterbegin', icon(e.dataset.icon)))
const pages = {
  config: ['使用指南', '全局配置', '设置整个页面的玻璃材质，也可以只调整一个场景或一个组件。'],
  button: ['组件', 'Button 按钮', '点击触发操作，按住轻拖可观察玻璃的拉伸与回弹。'],
  switch: [
    '组件',
    'Switch 开关',
    '点击切换状态，按住滑钮左右拖动，松手后滑钮停在端点。<code>knob-bounce</code> 默认为 0。',
  ],
  slider: ['组件', 'Slider 滑块', '拖动滑钮调节数值，也可以聚焦后使用方向键微调。'],
  glass: ['组件', 'Glass 玻璃面板', '按住面板拖动，观察网格在玻璃边缘的弯曲。'],
}
// Keep the authored markup for exports. Connected custom elements add runtime attributes.
const disabled = ['disabled', '禁用交互', 'boolean', 'false']
const valueRow = ['value', '当前选中项的值', 'string', '首个可用项']
const itemRows = [
  ['value', '用于父组件匹配选中项的标识', 'string', '空字符串'],
  disabled,
  ['aria-controls', '与选项关联的内容面板 ID', 'string', '未设置'],
]
const tabIcon = (path) => `
    <svg slot="icon" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
      <path d="${path}"/>
    </svg>`
const homeIcon = tabIcon('M3 10l9-7 9 7v11h-6v-7H9v7H3z')
const activityIcon = tabIcon('M2 12h5l3-8 4 16 3-8h5')
const selectionRows = [
  valueRow,
  disabled,
  ['orientation', '横向 horizontal 或纵向 vertical', 'string', 'horizontal'],
  ['sizing', '等宽 equal 或按内容 content 分配空间', 'string', 'equal'],
  ['active-color', '玻璃覆盖区域的文字与图标颜色，支持三位或六位十六进制色值', 'string', '继承文字颜色'],
  ['indicator', '指示器覆盖整个选项 cell 或仅覆盖内容 content', 'string', 'cell'],
  ['panels', '按 aria-controls 同步显示对应面板', 'boolean', 'false'],
]
const tempoRow = ['tempo', '快速模式用 250 ms 打开，200 ms 关闭', 'default | quick', 'default']
const popupRows = [
  tempoRow,
  ['opening', '拉伸、原地展开或生长', 'stretch | morph | grow', '随组件变化'],
  ['open', '是否展开浮层', 'boolean', 'false'],
  ['placement', '相对触发器的方向与对齐方式', 'string', 'bottom-start'],
  ['radius', '浮层圆角半径，单位为 px', 'number', '22'],
]
const durationRow = ['duration', '自动关闭前的毫秒数，0 表示保持显示', 'number', '4000']
const readOnly = ['readonly', '允许聚焦，禁止更改选中值', 'boolean', 'false']
const actionRows = [
  disabled,
  ['action', '通过 JS 属性设置操作，返回 Promise 时等待结果', '函数', '未设置'],
  ['reset-after', '成功后回到初始状态的毫秒数，0 表示不自动重置', 'number', '0'],
]
const asyncDemo = (stage) => {
  stage.firstElementChild.action = () => new Promise((resolve) => setTimeout(resolve, 900))
}
const options = `<liquid-option value="draft">草稿</liquid-option>
  <liquid-option value="ready">待发布</liquid-option>
  <liquid-option value="sent" disabled>已发布</liquid-option>`
const componentDocs = {
  stage: {
    title: 'Stage 舞台',
    tip: '点击「切换主题」，观察从按钮中心展开的玻璃波纹。减少动态效果时直接切换。',
    body: `<liquid-card>
  <strong>消息通知</strong>
  <liquid-switch aria-label="消息通知" checked></liquid-switch>
</liquid-card>
<liquid-button size="md">切换主题</liquid-button>`,
    css: 'liquid-glass-stage {flex-direction:column} liquid-card {display:flex;align-items:center;justify-content:space-between;width:min(82%,280px);padding:26px;font-size:16px} liquid-glass-stage[data-theme=dark] {color:white;color-scheme:dark}',
    init: (stage) => {
      const button = stage.querySelector('liquid-button')
      stage.removeAttribute('data-theme')
      button.onclick = () => {
        const change = () => {
          stage.dataset.theme = stage.dataset.theme === 'dark' ? 'light' : 'dark'
        }
        if (!LiquidGlass.sweepPage({ ...LiquidGlass.sweepFrom(button, 'center'), change })) change()
      }
    },
    rows: [

      ['src', '背景图片 URL，跨域图片需要允许 CORS', 'string', '未设置'],
      ['source', '通过 JS 属性传入图片、视频或画布', 'GlassSource', '未设置'],
      ['dpr', '渲染像素倍率，最高为 2', 'number', '设备像素比，最高 2'],
      ['sweepPage()', '整页波纹过渡。返回 false 时由调用方直接执行 change', '函数', '—'],
      ['sweepFrom()', '用元素中心定位波纹，可从中心或四边展开', '函数', '—'],
      ['setGlassTempo()', '调整文字、弹层和折叠速度', 'default | quick', 'default'],
      ['tempo', '弹层、手风琴和文字切换的速度', 'default | quick', 'default'],
      ['invalidate()', '绘制新画布帧后请求更新', '方法', '—'],
    ],
  },
  swap: {
    title: 'Swap 内容切换',
    tip: '点击按钮，观察新文字逐字从模糊变清晰。图标和其他内容作为整体淡入。',
    body: `<liquid-button><liquid-swap>关注</liquid-swap></liquid-button>`,
    init: (stage) => {
      const word = stage.querySelector('liquid-swap')
      stage.querySelector('liquid-button').onclick = () => {
        word.textContent = word.textContent === '关注' ? '已关注' : '关注'
      }
    },
    rows: [['tempo', '文字逐字出现，每字间隔 10 ms，快速模式将单字时长从 400 ms 缩短到 250 ms', 'default | quick', 'default']],
  },
  reveal: {
    title: 'Reveal 展开文字',
    tip: '点击加号展开文字，再次点击收起。宽度随内容变化，过渡持续 320 ms。',
    body: `<liquid-button aria-label="新建项目">
  <liquid-reveal keep><span slot="icon">＋</span>新建项目</liquid-reveal>
</liquid-button>`,
    init: (stage) => {
      const reveal = stage.querySelector('liquid-reveal')
      stage.querySelector('liquid-button').onclick = () => { reveal.shown = !reveal.shown }
    },
    rows: [['shown', '展开文字', 'boolean', 'false'], ['keep', '展开后保留图标', 'boolean', 'false'],
      ['slot="icon"', '收起时显示的图标', '插槽', '空']],
  },
  actionButton: {
    title: 'Action 异步按钮',
    tip: '点击保存，观察按钮从等待到成功的变化。示例用定时器模拟保存。',
    body: '<liquid-action-button pending-label="保存中" success-label="已保存" error-label="重试" reset-after="1600">保存更改</liquid-action-button>',
    init: asyncDemo,
    rows: actionRows,
  },
  buttonGroup: {
    title: 'Group 按钮组',
    tip: '把原生 button 直接放在按钮组内。点击切换对齐方式，按住可看到玻璃在指尖处亮起。',
    body: `<liquid-button-group aria-label="对齐方式">
  <button type="button" aria-pressed="true">左对齐</button>
  <button type="button" aria-pressed="false">居中</button>
  <button type="button" aria-pressed="false">右对齐</button>
</liquid-button-group>`,
    css: 'liquid-button-group {--inset:clamp(8px,3vw,16px)} liquid-button-group button[aria-pressed=true] {color:#125bc9}',
    init: (stage) => {
      const buttons = stage.querySelectorAll('liquid-button-group > button')
      for (const button of buttons)
        button.onclick = () => {
          for (const item of buttons) item.setAttribute('aria-pressed', String(item === button))
        }
    },
    rows: [
      ['orientation', '横排 horizontal 或竖排 vertical', 'string', 'horizontal'],
      ['aria-pressed', '设置在子按钮上，由应用更新选中状态', 'true / false', '未设置'],
      disabled,
    ],
  },
  checkbox: {
    title: 'Checkbox 多选框',
    tip: '点击勾选或取消。每个选项都可以独立提交到表单。',
    body: `<label><liquid-checkbox aria-label="邮件" name="news" value="mail" checked></liquid-checkbox> 邮件</label>
<label><liquid-checkbox aria-label="短信" name="news" value="sms"></liquid-checkbox> 短信</label>`,
    css: 'label {display:flex;align-items:center;gap:8px;font-size:16px}',
    rows: [
      ['checked', '是否勾选', 'boolean', 'false'],
      ['name', '提交表单时的字段名', 'string', '未设置'],
      ['value', '勾选后提交的值', 'string', 'on'],
      disabled,
    ],
  },
  lens: {
    title: 'Lens 移动透镜',
    tip: '点击原生按钮移动透镜。透镜跟随选中状态，键盘操作和业务逻辑仍由原来的按钮控制。',
    body: `<liquid-lens aria-label="视图" role="group">
  <button type="button" aria-pressed="true">列表</button>
  <button type="button" aria-pressed="false">看板</button>
  <button type="button" aria-pressed="false">日历</button>
</liquid-lens>`,
    css: 'liquid-lens button {border:0;background:none;border-radius:24px;padding:10px 16px;font:inherit;color:inherit;cursor:pointer} liquid-lens button[aria-pressed=true] {color:#105ccc}',
    init: (stage) => {
      const buttons = stage.querySelectorAll('liquid-lens button')
      for (const item of buttons) item.onclick = () => {
        for (const button of buttons) button.ariaPressed = String(button === item)
      }
    },
    rows: [['value', '匹配子项 value 或 data-value，留空时跟随 ARIA 选中状态', 'string', '未设置'],
      ['orientation', '透镜运动方向', 'horizontal | vertical', 'horizontal']],
  },
  segmented: {
    title: 'Segmented 分段器',
    tip: '快速点选「周」和「年」观察反向滑动。停稳后长按另一项，松手确认，按 Esc 取消。',
    body: `<liquid-segmented value="month" aria-label="时间范围">
  <liquid-segment value="week">周</liquid-segment>
  <liquid-segment value="month">月</liquid-segment>
  <liquid-segment value="year">年</liquid-segment>
</liquid-segmented>`,
    rows: [...selectionRows, ['rest-frost', '静止时选中项的磨砂浓度，0 到 1', 'number', '0.46']],
  },
  segment: {
    title: 'Segment 分段项',
    tip: '按住左右拖动，观察文字随玻璃靠近而放大。每个分段项用 value 标识。',
    body: `<liquid-segmented value="month" aria-label="统计周期">
  <liquid-segment value="week">周</liquid-segment>
  <liquid-segment value="month">月</liquid-segment>
</liquid-segmented>`,
    rows: itemRows,
  },
  tabBar: {
    title: 'Tab Bar 标签栏',
    tip: '按住「收藏」，观察玻璃滑过「动态」时的图标折射。拖回「概览」或松手切换。',
    body: `<liquid-tab-bar value="overview" active-color="#105ccc" aria-label="工作区">
  <liquid-tab value="overview">${homeIcon}概览</liquid-tab>
  <liquid-tab value="activity">${activityIcon}动态</liquid-tab>
  <liquid-tab value="saved">${tabIcon('M6 3h12v18l-6-4-6 4z')}收藏</liquid-tab>
</liquid-tab-bar>`,
    rows: [...selectionRows, ['rest-frost', '静止时选中标签的磨砂浓度，0 到 1', 'number', '0.46']],
  },
  tab: {
    title: 'Tab 标签项',
    tip: '用方向键切换，观察选中色如何随玻璃移动。图标放在 Tab 的 icon 插槽里。',
    body: `<liquid-tab-bar value="overview" active-color="#105ccc" aria-label="项目导航">
  <liquid-tab value="overview">${homeIcon}概览</liquid-tab>
  <liquid-tab value="activity">${activityIcon}动态</liquid-tab>
</liquid-tab-bar>`,
    rows: itemRows,
  },
  input: {
    title: 'Input 输入框',
    tip: '输入不完整的邮箱并移开焦点，观察校验提示。点击右侧清除按钮清空内容。',
    body: `<liquid-input size="lg" clear-label="清空邮箱">
  <span slot="start">@</span>
  <input aria-label="邮箱" name="email" type="email" placeholder="请输入邮箱" />
  <span slot="error">请输入完整的邮箱地址</span>
</liquid-input>`,
    init: (stage) => {
      const email = stage.querySelector('input')
      email.onblur = () => email.checkValidity()
    },
    rows: [
      ['size', '控制外壳尺寸，lg 可增大输入区域', 'string', '常规'],
      ['no-clear', '隐藏清除按钮', 'boolean', 'false'],
      ['clear-label', '清除按钮的无障碍名称', 'string', 'Clear'],
      ['slot="error"', '原生校验失败或 aria-invalid 为 true 时展示', '插槽', '空'],
      ['type / name', '写在内部原生 input 上，指定输入类型和表单字段名', 'string', 'text / 空字符串'],
    ],
  },
  search: {
    title: 'Search 搜索',
    tip: '输入「玻璃」或「按钮」，用方向键浏览本地结果，按回车选中。',
    body: '<liquid-search label="搜索文档" placeholder="搜索组件" empty-label="没有匹配的组件"></liquid-search>',
    init: (stage) => {
      stage.querySelector('liquid-search').layers = [
        {
          value: 'components',
          label: '组件',
          items: [
            { value: 'glass', label: '玻璃面板' },
            { value: 'button', label: '按钮' },
            { value: 'group', label: '按钮组' },
          ],
        },
      ]
    },
    rows: [
      ['layers', '通过 JS 属性设置搜索分组及候选项', 'LiquidSearchLayer[]', '[]'],
      ['label', '搜索框的无障碍名称', 'string', 'Search'],
      ['placeholder', '输入为空时显示的提示', 'string', '同 label'],
      ['limit', '结果数量上限，1 到 500', 'number', '50'],
      ['layers-after', '显示分组前的等待时间，单位为 ms', 'number', '2000'],
      disabled,
    ],
  },
  select: {
    title: 'Select 选择器',
    tip: '展开选择器，输入「草」筛选状态，按回车确认。清空搜索词后可查看全部选项。',
    body: `<liquid-select search="搜索状态" empty="没有匹配的状态" aria-label="发布状态" placeholder="选择发布状态">
  ${options}
</liquid-select>`,
    rows: [
      ['search', '启用筛选，按选项文字和 group 搜索', 'string', '未设置'],
      ['empty', '无匹配项时的提示', 'string', 'No results'],
      ['value', '选中项的值，设置占位符时可留空', 'string', '无占位符时选中首项'],
      ['placeholder', '未选择时显示的提示', 'string', '未设置'],
      disabled,
      ...popupRows,
    ],
  },
  option: {
    title: 'Option 选项',
    tip: '在 Select 或 Wheel 中声明选项。展开列表查看已禁用的「已发布」。',
    body: `<liquid-select aria-label="发布状态" value="ready">
  ${options}
</liquid-select>`,
    rows: [
      ['value', '父组件读取的选项值', 'string', '选项文字'],
      disabled,
      ['hidden', '从候选列表中隐藏', 'boolean', 'false'],
    ],
  },
  card: {
    title: 'Card 卡片',
    tip: '卡片用于承载标题和正文。调整 radius 可以改变网格在四角的弯曲范围。',
    body: `<liquid-card radius="28">
  <strong>项目概览</strong>
  <div>待处理 3 项 · 已完成 2 项</div>
</liquid-card>`,
    css: 'liquid-card {width:min(82%,308px);padding:26px 28px;line-height:1.7} strong {display:block;font-size:19px;margin-bottom:6px}',
    rows: [

            ['radius', '圆角半径，单位为 px', 'number', '28'],
      ['--card-radius', '未设置 radius 时使用的 CSS 圆角', '长度', '28px'],
    ],
  },
  popover: {
    title: 'Popover 气泡框',
    tip: '点击「查看说明」展开气泡框，点击外部或按 Esc 收起。',
    body: `<liquid-popover placement="bottom" aria-label="自动保存">
  <liquid-button slot="trigger">查看说明</liquid-button>
  <strong>自动保存</strong>
  <div>更改会保存在当前设备上。</div>
</liquid-popover>`,
    rows: popupRows,
  },
  dropdownMenu: {
    title: 'Dropdown 下拉菜单',
    tip: '点击「导出」，观察按钮和菜单之间的玻璃连接。选择格式后菜单收回，按钮显示所选格式。',
    body: `<liquid-dropdown-menu placement="bottom" aria-label="导出格式">
  <liquid-button slot="trigger">导出 ⌄</liquid-button>
  <button type="button">PNG 图片</button>
  <button type="button">JPEG 图片</button>
  <button type="button">PDF 文档</button>
</liquid-dropdown-menu>`,
    init: (stage) => {
      for (const item of stage.querySelectorAll('button')) item.onclick = () => {
        stage.querySelector('liquid-button').textContent = item.textContent + ' ⌄'
      }
    },
    rows: [['slot="trigger"', '触发按钮，也可用含 data-trigger 的按钮组', '插槽', '空'], ...popupRows],
  },
  menu: {
    title: 'Menu 菜单',
    tip: '点击「更多操作」，用鼠标或方向键移动高亮。选中命令后，触发按钮显示所选操作。',
    body: `<liquid-menu placement="bottom" aria-label="文件操作">
  <liquid-button slot="trigger">更多操作</liquid-button>
  <button type="button">重命名</button>
  <button type="button">创建副本</button>
  <hr>
  <button type="button" role="menuitemcheckbox" aria-checked="true" data-keep-open>显示预览</button>
</liquid-menu>`,
    init: (stage) => {
      for (const b of stage.querySelectorAll('button:not([aria-checked])'))
        b.onclick = () => {
          stage.querySelector('liquid-button').textContent = b.textContent
        }
    },
    rows: [...popupRows,
      ['role', '设在原生按钮上，配合 aria-checked 表示勾选状态', 'menuitemradio | menuitemcheckbox', 'menuitem'],
      ['data-group', '标识互斥的单选项', 'string', '同一组'],
      ['data-keep-open', '勾选后继续显示菜单', 'boolean', 'false']],
  },
  dialog: {
    title: 'Dialog 对话框',
    tip: '点击打开模态对话框。使用关闭按钮或按 Esc 返回原来的操作位置。',
    body: `<liquid-button>打开对话框</liquid-button>
<liquid-dialog aria-label="同步完成">
  <strong>同步完成</strong>
  <div>所有更改已保存到本机。</div>
  <button type="button" data-close="">关闭</button>
</liquid-dialog>`,
    css: 'liquid-dialog button {margin-top:18px;border:0;background:transparent;color:#125bc9;cursor:pointer;font:inherit}',
    init: (stage) => {
      stage.querySelector('liquid-button').onclick = () => stage.querySelector('liquid-dialog').show()
    },
    rows: [
      ['open', '显示模态面板', 'boolean', 'false'],
      ['inline', '限制在舞台内，使用非模态对话框', 'boolean', 'false'],
      ['alert', '使用警告对话框语义', 'boolean', 'false'],
      ['show() / close()', '打开或关闭对话框', '方法', '—'],
    ],
  },
  badge: {
    title: 'Badge 徽标',
    tip: '徽标用于突出短状态。左侧保持动态效果，右侧通过 paused 暂停。',
    body: `<liquid-badge tint="#1964db" tint-opacity="0.9">同步中</liquid-badge>
<liquid-badge paused tint="#057961" tint-opacity="0.9">已完成</liquid-badge>`,
    css: 'liquid-badge {width:96px;height:34px;font-size:14px;color:white}',
    rows: [
      ['speed', '动画速率，范围 0 到 5', 'number', '0.4'],
      ['paused', '暂停动画', 'boolean', 'false'],
      ['tint', '徽标底色', 'string', '#3291ff'],
      ['tint-opacity', '底色浓度', 'number', '0.84'],
    ],
  },
  counter: {
    title: 'Counter 计数器',
    tip: '点击两侧按钮增减计数，观察数字翻动和千分位变化。',
    body: `<liquid-button icon-only aria-label="减少">−</liquid-button>
<liquid-card><liquid-counter value="1000" locale="zh-CN"></liquid-counter></liquid-card>
<liquid-button icon-only aria-label="增加">+</liquid-button>`,
    css: 'liquid-card {padding:10px 16px;text-align:center;font:600 24px system-ui;min-width:110px}',
    init: (stage) => {
      const count = stage.querySelector('liquid-counter')
      stage.firstElementChild.onclick = () => count.value--
      stage.lastElementChild.onclick = () => count.value++
    },
    rows: [
      ['value', '待显示的数值', 'number', '0'],
      ['locale', '数字格式的地区语言', 'string', '浏览器语言'],
      ['format', '通过 JS 属性配置数字格式', 'Intl.NumberFormatOptions', '{}'],
    ],
  },
  toast: {
    title: 'Toast 通知',
    tip: '点击重新显示通知。这里将 duration 设为 0，让通知保持可见，直到手动关闭。',
    body: `<liquid-button>重新显示通知</liquid-button>
<liquid-toast open duration="0" data-type="success">设置已保存</liquid-toast>`,
    css: 'liquid-toast {position:absolute;bottom:24px} liquid-button {margin-bottom:68px}',
    init: (stage) => {
      stage.querySelector('liquid-button').onclick = () => stage.querySelector('liquid-toast').show()
    },
    rows: [
      ['open', '显示当前通知', 'boolean', 'false'],
      durationRow,
      ['paused', '暂停关闭倒计时', 'boolean', 'false'],
      ['show()', '显示通知并重新计时', '方法', '—'],
    ],
  },
  toaster: {
    title: 'Toaster 通知组',
    tip: '点击发送通知，连续发送可查看堆叠效果。鼠标悬停时展开队列。',
    body: `<liquid-button>发送通知</liquid-button>
<liquid-toaster max-visible="3" align="center" side="top"></liquid-toaster>`,
    css: 'liquid-toaster {position:absolute;width:min(90%,320px)} liquid-button {margin-top:100px}',
    init: (stage) => {
      const queue = stage.querySelector('liquid-toaster')
      let count = 0
      stage.querySelector('liquid-button').onclick = () =>
        queue.show('已同步第 ' + ++count + ' 个文件', { type: 'success' })
      queue.show('同步已就绪', { duration: 0 })
    },
    rows: [
      ['max-visible', '同时可见的通知数，1 到 6', 'number', '3'],
      ['side', '从顶部 top 或底部 bottom 弹出', 'string', 'top'],
      ['align', 'start、center 或 end', 'string', 'end'],
      durationRow,
      ['show(title, options)', '将一条消息加入队列', '方法', '—'],
    ],
  },
  slideConfirm: {
    title: 'Slide 滑动确认',
    tip: '把手柄拖到轨道末端确认导出。未达到阈值就松手，手柄会回到起点。',
    body: '<liquid-slide-confirm size="md" mirror threshold="0.9" reset-after="1600" pending-label="导出中" success-label="已导出">滑动导出</liquid-slide-confirm>',
    init: asyncDemo,
    rows: [
      ['size', '轨道高度依次为 40、48、56、96 px', 'sm | md | lg | xl', 'md'],
      ['mirror', '拖动时让手柄边缘反射周围颜色', 'boolean', 'false'],
      ['no-fill', '隐藏手柄后方的填充色', 'boolean', 'false'],
      ['no-shimmer', '关闭提示文字的扫光', 'boolean', 'false'],
      ['no-hint', '关闭首次触摸前每 4.2 秒的轻推提示', 'boolean', 'false'],
      ['slot="icon"', '替换初始箭头', '插槽', '箭头'],
      ['threshold', '确认所需的滑动比例，范围 0.5 到 1', 'number', '0.9'], ...actionRows],
  },
  wheel: {
    title: 'Wheel 滚轮',
    tip: '上下拖动或滚动鼠标滚轮，选择提醒时间。中间的玻璃条指示当前选项。',
    body: `<liquid-wheel value="15" loop aria-label="提前提醒">
  <liquid-option value="5">5 分钟</liquid-option>
  <liquid-option value="10">10 分钟</liquid-option>
  <liquid-option value="15">15 分钟</liquid-option>
  <liquid-option value="30">30 分钟</liquid-option>
  <liquid-option value="60">1 小时</liquid-option>
</liquid-wheel>`,
    rows: [valueRow, ['loop', '在首尾循环滚动', 'boolean', 'false'], readOnly, disabled],
  },
  dateReel: {
    title: 'Date Reel 日期',
    tip: '分别滚动年、月、日三列，选择日期。切换月份时会自动处理每月天数。',
    body: '<liquid-date-reel mode="date" value="2026-12-25" aria-label="选择日期" lang="zh-CN"></liquid-date-reel>',
    rows: [
      ['mode', 'date、time 或 datetime', 'string', 'datetime'],
      ['value', '选择值，日期模式下为 YYYY-MM-DD', 'string', '当前时间'],
      ['min / max', '允许选择的起止值', 'string', '未设置'],
      ['minute-step', '分钟间隔可选 1、5、10、15、30', 'number', '1'],
      ['hour-cycle', '12 或 24 小时制', 'number', '24'],
      readOnly,
      disabled,
    ],
  },
  carousel: {
    title: 'Carousel 轮播',
    tip: '左右拖动切换页面，也可以点击下方玻璃控制栏中的箭头或指示点。',
    body: `<liquid-carousel fade index="1" aria-label="工作日程">
  <div>09:30　项目例会</div>
  <div>14:00　设计评审</div>
  <div>17:30　进度同步</div>
</liquid-carousel>`,
    css: 'liquid-carousel {width:min(92%,460px);--slide-size:min(74%,230px);text-align:center;font-size:16px;font-weight:600} liquid-carousel > div {padding:26px 0;border-radius:18px;background:#cbdffd99}',
    rows: [
      ['fade', '淡出两端，宽屏渐进模糊，窄屏只渐隐以减轻遮挡', 'boolean', 'false'],
      ['index', '当前页序号，从 0 开始', 'number', '0'],
      ['orientation', '横向 horizontal 或纵向 vertical', 'string', 'horizontal'],
      ['interval', '自动切换间隔，单位为 ms', 'number', '0'],
      ['playing', '启用定时播放，需指定正间隔', 'boolean', 'false'],
    ],
  },
  accordion: {
    title: 'Accordion 折叠',
    tip: '点击标题展开正文，再点击收起。multiple 允许多项同时展开。',
    body: `<liquid-accordion multiple aria-label="常见问题">
  <liquid-accordion-item value="shipping">
    <span slot="label">配送需要多久？</span>
    通常在两个工作日内发出。
  </liquid-accordion-item>
  <liquid-accordion-item value="returns">
    <span slot="label">如何申请退货？</span>
    在订单详情页选择申请退货。
  </liquid-accordion-item>
</liquid-accordion>`,
    rows: [
      ['value', '展开项的标识，多项用空格分隔', 'string', '空字符串'],
      ['multiple', '允许同时展开多项', 'boolean', 'false'],
      ['variant', '设为 tiles 使用平铺布局', 'string', '未设置'],
    ],
  },
  accordionItem: {
    title: 'Item 折叠项',
    tip: 'label 插槽提供收起时的标题。点击右侧图标，在标题与正文之间切换。',
    body: `<liquid-accordion value="shipping">
  <liquid-accordion-item value="shipping">
    <span slot="label">配送说明</span>
    订单确认后，通常在两个工作日内发出。
  </liquid-accordion-item>
</liquid-accordion>`,
    rows: [
      ['value', '同组内唯一的非空标识', 'string', '空字符串'],
      ['slot="label"', '收起时展示的标题', '插槽', '空'],
      disabled,
    ],
  },
  sheet: {
    title: 'Sheet 底部面板',
    tip: '拖动顶部把手切换三档高度，或聚焦把手后使用方向键。',
    body: `<liquid-sheet snap="half" handle-label="调整面板高度">
  <strong>周末出行</strong>
  <div>09:30　湖畔步道</div>
  <div>11:00　森林公园</div>
  <div>14:30　山顶观景台</div>
</liquid-sheet>`,
    css: 'liquid-sheet {position:absolute;inset:auto 0 0;margin:auto;width:min(86%,380px);--sheet-peek:76px;--sheet-half:142px;--sheet-full:218px;line-height:2.1}',
    rows: [
      ['snap', '停靠高度为 peek、half 或 full', 'string', 'peek'],
      ['expand()', '展开至 full', '方法', '—'],
      ['collapse()', '收起至 peek', '方法', '—'],
    ],
  },
  dock: {
    title: 'Dock 停靠栏',
    tip: '悬停或聚焦时，当前入口放大，相邻入口让出空间。点击切换当前入口。',
    body: `<liquid-dock aria-label="主导航">
  <button type="button" aria-current="true">首页</button>
  <button type="button">搜索</button>
  <button type="button">收藏</button>
  <button type="button">我的</button>
</liquid-dock>`,
    css: 'liquid-dock button {font-size:14px} liquid-dock button[aria-current=true] {color:#125bc9;font-weight:600}',
    init: (stage) => {
      const buttons = stage.querySelectorAll('button')
      for (const button of buttons)
        button.onclick = () => {
          for (const item of buttons) item.setAttribute('aria-current', String(item === button))
        }
    },
    rows: [
      ['aria-label', '为整组入口提供无障碍名称', 'string', '未设置'],
      ['aria-current', '标记当前入口，设置在子按钮上', 'string', '未设置'],
    ],
  },
  fab: {
    title: 'FAB 悬浮按钮',
    tip: '点击加号展开快捷操作。选择其中一项或按 Esc 收起。',
    body: `<liquid-fab aria-label="新建">
  <button slot="action" type="button">文件</button>
  <button slot="action" type="button">目录</button>
</liquid-fab>`,
    css: 'liquid-fab {margin:94px 0 0 80px;font-size:13px}',
    rows: [
      ['open', '展开快捷操作', 'boolean', 'false'],
      ['slot="action"', '作为快捷操作的按钮', '插槽', '空'],
      disabled,
    ],
  },
}
for (const [key, doc] of Object.entries(componentDocs)) pages[key] = ['组件', doc.title, doc.tip]
paths.config =
  'M3 6h4m5 0h9M3 12h11m5 0h2M3 18h6m5 0h7M12 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M19 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M14 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0'
const link = (k) => '<a class="navitem" href="#' + k + '">' + icon(k) + pages[k][1] + '</a>'
let last = ''
for (const [k, p] of Object.entries(pages)) {
  if (last !== p[0])
    $('aside').insertAdjacentHTML('beforeend', '<div class="sidehead">' + (last = p[0]) + '</div>')
  $('aside').insertAdjacentHTML('beforeend', link(k))
}
function backdrop(width = 960, height = 240) {
  const c = document.createElement('canvas'),
    g = c.getContext('2d')
  c.width = width * 2
  c.height = height * 2
  g.scale(2, 2)
  const panel = page === 'glass' || !!componentDocs[page],
    step = panel ? (width < 460 ? 28 : 36) : width < 460 ? 32 : 44
  g.save()
  g.translate(width / 2, height / 2)
  g.scale(Math.min(width * 0.53, 454), height * 0.6)
  const fade = g.createRadialGradient(0, 0, 0, 0, 0, 1)
  fade.addColorStop(0, panel ? 'rgba(72,74,89,.31)' : 'rgba(72,74,89,.23)')
  fade.addColorStop(0.43, panel ? 'rgba(72,74,89,.22)' : 'rgba(72,74,89,.17)')
  fade.addColorStop(0.74, 'rgba(72,74,89,.065)')
  fade.addColorStop(1, 'rgba(72,74,89,0)')
  g.fillStyle = fade
  g.fillRect(-1, -1, 2, 2)
  g.restore()
  const layer = document.createElement('canvas')
  layer.width = c.width
  layer.height = c.height
  const pen = layer.getContext('2d')
  pen.scale(2, 2)
  pen.translate(Math.round(width / 2) + 0.5, Math.round(height / 2) + 0.5)
  pen.strokeStyle = '#fff'
  pen.lineWidth = 1
  pen.beginPath()
  for (let x = step / 2; x < width / 2; x += step)
    for (const dir of [-1, 1]) {
      pen.moveTo(x * dir, -height / 2)
      pen.lineTo(x * dir, height / 2)
    }
  for (let y = -step * Math.ceil(height / step); y < height; y += step) {
    pen.moveTo(-width / 2, y - 9)
    pen.lineTo(width / 2, y - 9)
  }
  pen.stroke()
  const grid = document.createElement('canvas')
  grid.width = c.width
  grid.height = c.height
  const ctx = grid.getContext('2d')
  ctx.scale(2, 2)
  ctx.fillStyle = '#ececef'
  ctx.fillRect(0, 0, width, height)
  g.globalCompositeOperation = 'destination-in'
  g.drawImage(layer, 0, 0, width, height)
  ctx.drawImage(c, 0, 0, width, height)
  return grid
}
const watchGrid = new ResizeObserver((entries) => {
  for (const { target: stage } of entries) {
    if (!stage.isConnected) {
      watchGrid.unobserve(stage)
      continue
    }
    const w = stage.clientWidth,
      h = stage.clientHeight
    if (!w || !h || (stage.source?.width === w * 2 && stage.source?.height === h * 2)) continue
    const canvas = backdrop(w, h)
    stage.style.backgroundImage = 'url(' + canvas.toDataURL() + ')'
    stage.source = canvas
  }
})
function paint(stage) {
  stage.addEventListener('liquid-error', () => feedback('无法渲染玻璃，请检查 WebGL2 支持'))
  watchGrid.observe(stage)
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const highlight = (s) =>
  esc(s).replace(
    /(&lt;\/?[\w-]+|&gt;)|("[^"]*")|([\w-]+)(?==| |&gt;)/g,
    (all, t, v) => '<span class="' + (t ? 'tag' : v ? 'str' : 'attr') + '">' + all + '</span>',
  )
let page, timer
const feedback = (t) => {
  clearTimeout(timer)
  $('#msg').textContent = t
  $('#msg').hidden = false
  timer = setTimeout(() => ($('#msg').hidden = true), 1750)
}
const table = (heads, rows) =>
  '<div class="scroll"><table><thead><tr>' +
  heads.map((h) => '<th>' + h + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows.map((r) => '<tr>' + r.map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('') +
  '</tbody></table></div>'
// Keep editor controls outside the example stage so edits never change their own optics.
function adjustmentStage(content, className) {
  return `<liquid-glass-stage class="adjustments ${className}" strength="9" thickness="10" blur-radius="0" highlight="0.9" active-tint="#1667e3">${content}</liquid-glass-stage>`
}
function adjuster(id, label, max, step, value) {
  return `<label for="${id}">${label}</label>
   <liquid-slider id="${id}" aria-label="${label}" min="0" max="${max}" step="${step}" value="${value}"></liquid-slider>
   <output for="${id}">${value}</output>`
}
function mountAdjusters() {
  for (const stage of $$('.adjustments')) {
    const tile = document.createElement('canvas')
    tile.width = tile.height = 4
    const ctx = tile.getContext('2d')
    ctx.fillStyle = getComputedStyle(stage).backgroundColor
    ctx.fillRect(0, 0, 4, 4)
    stage.source = tile
  }
}
const languages = ['组件代码', 'HTML', 'Vue', 'React', 'Next.js']
function sample(id, body, controls = '') {
  return `<div class="example" id="${id}">
    <liquid-glass-stage class="scene ${id}">${body}</liquid-glass-stage>${controls}
    <div class="examplebar"><button class="action toggle">${icon('code')}<span>查看代码</span></button>
      <div class="actions"><button title="重置示例" aria-label="重置示例" class="iconbtn reset">${icon('reset')}</button>
        <button class="iconbtn save" title="下载独立 HTML" aria-label="下载独立 HTML">${icon('down')}</button>
        <span class="sep"></span><button class="action copy">${icon('copy')}复制代码</button></div></div>
    <div class="source" hidden><div class="codeHead">${languages.map((s) => '<button>' + s + '</button>').join('')}</div>
      <p class="codeHint"></p><pre><code></code></pre></div></div>`
}
const exampleCSS = {
  button: '',
  switch: 'liquid-switch { width: 88px; height: 39px }',
  glass:
    'liquid-glass { display: grid; place-items: center; width: min(65%, 260px); height: 132px; font: 600 20px system-ui }',
  config: 'liquid-glass { display: grid; place-items: center; width: 130px; height: 72px }',
  slider: 'liquid-slider { width: min(75%, 360px) }',
}
function exampleCode(language, source) {
  const doc = componentDocs[page]
  const bind = doc?.init ? '(' + doc.init.toString() + ')(document.querySelector("liquid-glass-stage"))' : ''
  const script = bind ? '\n<script>\n' + bind + '\n</script>' : ''
  if (language === '组件代码') return source + script
  const stage =
    doc || page === 'config'
      ? source
      : `<liquid-glass-stage src="./background.png">\n  ${source.replaceAll('\n', '\n  ')}\n</liquid-glass-stage>`
  const styles = doc
    ? sceneCSS(page)
    : `liquid-glass-stage { display:flex; min-height:270px; align-items:center; justify-content:center; flex-wrap:wrap; gap:16px; color:#191a20 }\n${exampleCSS[page]}`
  const init = sourceGlobal()
  if (language === 'HTML')
    return `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<script src="./liquid-glass.iife.js"></script>
<style>${styles}</style>
${init ? '<script>' + init + '</script>\n' : ''}${stage}${script}`
  const markup = stage.replace('./background.png', '/background.png')
  const register = bind.includes('LiquidGlass.')
    ? "import * as LiquidGlass from 'liquid-glass-elements'\n" + init
    : init
    ? "import { configure } from 'liquid-glass-elements'\n" + init.replace('LiquidGlass.', '')
    : "import 'liquid-glass-elements'"
  if (language === 'Vue')
    return `<script setup>
${register}${bind ? "\nimport { onMounted } from 'vue'\nonMounted(() => {\n  " + bind + '\n})' : ''}
</script>
<template>
  ${markup.replaceAll('\n', '\n  ')}
</template>
<style scoped>${styles}</style>`
  const next = language === 'Next.js'
  const imports =
    (next ? "'use client'" : register) + (next || bind ? "\nimport { useEffect } from 'react'" : '')
  const setupCode = next
    ? `void import('liquid-glass-elements').then((LiquidGlass) => {
      ${init}
      ${bind}
    })`
    : bind
  const effect = setupCode
    ? `  useEffect(() => {
    ${setupCode}
  }, [])\n`
    : ''
  return `${imports}

export default function Example() {
${effect}  return (
    <>
      <style>{${JSON.stringify(styles)}}</style>
      ${markup.replaceAll('\n', '\n      ')}
    </>
  )
}`
}
async function download(source, scene) {
  const url = document.getElementById('lib').src
  let script = url
  if (!url.startsWith('data:')) {
    const response = await fetch(url)
    if (!response.ok) throw Error('bundle unavailable')
    const bytes = new Uint8Array(await response.arrayBuffer())
    script =
      'data:text/javascript;base64,' + btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
  }
  const file = exampleCode('HTML', source)
    .replace('./liquid-glass.iife.js', () => script)
    .replace('./background.png', () => scene.source.toDataURL())
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([file], { type: 'text/html;charset=utf-8' }))
  link.download = 'liquid-' + page + '.html'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 4000)
}
function setup(id, source, reset, opened) {
  const host = $('#' + id),
    get = (s) => host.querySelector(s),
    view = get('.source'),
    toggle = get('.toggle')
  let language = page === 'config' ? 'HTML' : '组件代码'
  const content = () => exampleCode(language, source())
  const sync = () => {
    if (!view.hidden) get('pre code').innerHTML = highlight(content())
  }
  function open(v) {
    view.hidden = !v
    toggle.setAttribute('aria-expanded', v)
    toggle.classList.toggle('open', v)
    get('.toggle span').textContent = v ? '收起代码' : '查看代码'
    sync()
  }
  toggle.onclick = () => open(view.hidden)
  get('.reset').onclick = () => {
    reset()
    sync()
    feedback('已重置示例')
  }
  get('.save').onclick = () =>
    download(source(), get('.scene')).catch(() => feedback('下载失败，请使用离线文档或开发服务器'))
  get('.copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(content())
      feedback('代码已复制')
    } catch {
      open(true)
      const range = document.createRange()
      range.selectNodeContents(get('code'))
      const sel = getSelection()
      sel.removeAllRanges()
      sel.addRange(range)
      feedback(document.execCommand('copy') ? '代码已复制' : '已选中代码，请手动复制')
    }
  }
  const tabs = Array.from(host.querySelectorAll('.codeHead button'))
  function select(name) {
    language = name
    get('.codeHint').textContent =
      {
        HTML: '同目录放置 liquid-glass.iife.js 和 background.png，或点击下载图标获取独立 HTML。',
        Vue: '安装 liquid-glass-elements，配置 Vue 的 isCustomElement 识别 liquid- 前缀，将 background.png 放到 public 目录。',
        React: '使用 React 19，安装 liquid-glass-elements，将 background.png 放到 public 目录。',
        'Next.js': '安装 liquid-glass-elements，将 background.png 放到 public 目录。示例在客户端注册组件。',
      }[name] || ''
    for (const button of tabs) {
      const on = button.textContent === name
      button.classList.toggle('active', on)
      button.setAttribute('aria-pressed', on)
    }
    sync()
  }
  tabs.forEach((b) => (b.onclick = () => select(b.textContent)))
  paint(get('.scene'))
  select(language)
  open(opened)
  return sync
}

const settings = [
  ['blur-radius', '模糊半径', 'blurRadius', 24, 0.1, 'px'],
  ['strength', '折射强度', 'strength', 120, 1, ''],
  ['highlight', '高光强度', 'highlight', 1, 0.01, ''],
  ['thickness', '玻璃厚度', 'thickness', 160, 1, 'px'],
]
const globalValues = {}
const apiRows = {
  button: [
    ['tint', '玻璃染色，支持三位或六位十六进制颜色', 'string', '无'],
    ['tint-opacity', '设置染色后的浓度，0 到 1', 'number', '0.08'],
    ['disabled', '禁用按钮', 'boolean', 'false'],
    ['loading', '显示加载指示并阻止点击', 'boolean', 'false'],
    ['icon-only', '使用圆形按钮', 'boolean', 'false'],

    ['size', '高度依次为 32、40、48、64 px', 'sm | md | lg | xl', 'md'],
    ['spring', '按压形变，设为 none 关闭', 'press | none', 'press'],
  ],
  switch: [
    ['spring', '按住滑钮可以观察折射，设为 none 关闭放大', 'press | none', 'press'],
    ['checked', '当前开启状态', 'boolean', 'false'],
    ['disabled', '禁用开关', 'boolean', 'false'],
    ['active-tint', '开启时的轨道颜色', 'string', '#30d158'],
    ['rest-frost', '静止滑钮的磨砂程度，0 到 1', 'number', '0.32'],
    ['knob-bounce', '松手回弹幅度，0 到 0.6', 'number', '0'],
  ],
  slider: [
    ['value', '当前值', 'number', '区间中点'],
    ['min', '最小值', 'number', '0'],
    ['max', '最大值', 'number', '100'],
    ['step', '步长，支持小数或 any', 'number | string', '1'],
    ['ticks', '刻度分段数，0 到 100', 'number', '0'],
    ['show-value', '在轨道上方显示数值', 'boolean', 'false'],
    ['disabled', '禁用交互', 'boolean', 'false'],
    ['rest-frost', '静止滑钮的磨砂程度', 'number', '0.32'],
  ],
  glass: [
    ['inner-shadow', '内侧阴影强度，0 到 1', 'number', '0'],
    ['outer-shadow', '外侧阴影强度，0 到 1', 'number', '0'],
    ['tint', '玻璃染色', 'string', '无'],
    ['tint-opacity', '指定染色后的浓度，0 到 1', 'number', '0.08'],
    ['radius', '圆角半径，单位为 px', 'number', '40'],
    ['reflection', '周围环境的反射强度', 'number', '0'],
    ['spring', 'drag 可拖动，press 可按压', 'string', '未设置'],
  ],
}
const renders = {
  button: [
    '<liquid-button size="sm" spring="press" icon-only aria-label="返回">←</liquid-button>',
    '<liquid-button size="md" spring="press">归档</liquid-button>',
    '<liquid-button size="lg" spring="press">标为已读</liquid-button>',
    '<liquid-button size="xl" spring="press" icon-only aria-label="更多">···</liquid-button>',
  ],
  switch: [
    '<liquid-switch spring="press" aria-label="声音"></liquid-switch>',
    '<liquid-switch spring="press" checked aria-label="通知"></liquid-switch>',
  ],
  slider: ['<liquid-slider aria-label="音量" value="35" show-value></liquid-slider>'],
  glass: [
    '<liquid-glass spring="drag" highlight="0.95" inner-shadow="0.17" outer-shadow="0.13" tint="#ffffff" tint-opacity="0.16" blur-radius="1.5">Liquid Glass</liquid-glass>',
  ],
}
const sourceGlobal = () =>
  Object.keys(globalValues).length
    ? 'LiquidGlass.configure({ ' +
      Object.entries(globalValues)
        .map(([k, v]) => k + ': ' + v)
        .join(', ') +
      ' })'
    : ''

const localRows = { button: [0, 9, 0.9, 10], switch: [0, 9, 0.9, 10], glass: [0, 30, 0, 32] }
const samplesHTML = (k, arr) =>
  k === 'switch'
    ? arr.map((s, i) => '<div class="item">' + s + '<span>' + ['声音', '通知'][i] + '</span></div>').join('')
    : arr.join('')
function caption(k) {
  return (
    '<div class="crumb"><a href="#button">组件</a>' +
    icon('right') +
    pages[k][1].split(' ')[0] +
    '</div><h1>' +
    pages[k][1] +
    '</h1><p>' +
    pages[k][2] +
    '</p>'
  )
}

function cleanupCode(el) {
  const copy = el.cloneNode(true)
  if (el.localName === 'liquid-slider')
    for (const name of [
      'role',
      'tabindex',
      'aria-valuenow',
      'aria-valuemin',
      'aria-valuemax',
      'aria-orientation',
      'aria-disabled',
    ])
      copy.removeAttribute(name)
  for (const name of copy.getAttributeNames())
    if (name.startsWith('data-') || name === 'style' || name === 'class' || name === 'id')
      copy.removeAttribute(name)
  return copy.outerHTML.replace(/=""/g, '')
}
const examples = {
  button: {
    title: '自定义染色',
    tip: '通过 <code>tint</code> 和 <code>tint-opacity</code> 调整玻璃的颜色和浓度。',
    body: '<liquid-button spring="press" tint="#3078ff" tint-opacity="0.18">保存更改</liquid-button>',
    setting: ['tint-opacity', '染色浓度', 1, 0.01, 0.18],
    next: 'switch',
  },
  switch: {
    title: '滑钮回弹',
    tip: '调整 <code>knob-bounce</code> 后点击下方开关，和上方的零回弹做对比。',
    body: '<liquid-switch spring="press" aria-label="消息提醒" checked knob-bounce="0"></liquid-switch>',
    setting: ['knob-bounce', '回弹幅度', 0.6, 0.01, 0],
    next: 'slider',
  },
  slider: {
    title: '刻度分段',
    tip: '调整 <code>ticks</code> 控制刻度数量。拖动上面的滑钮可以看到实时数值。',
    body: '<liquid-slider aria-label="进度" value="50" ticks="10" show-value></liquid-slider>',
    setting: ['ticks', '分段数量', 20, 1, 10],
    next: 'glass',
  },
  glass: {
    title: '自定义折射',
    tip: '调节 <code>strength</code>，观察面板边缘的网格如何弯曲。',
    body: renders.glass[0].replace('spring=', 'strength="40" spring='),
    setting: ['strength', '折射强度', 120, 1, 40],
    next: 'stage',
  },
}
const isSelection = (k) => ['segmented', 'segment', 'tabBar', 'tab'].includes(k)
function sceneCSS(k) {
  const rules = [
    'liquid-glass-stage {position:relative;display:flex;align-items:center;justify-content:center;min-height:270px;gap:14px;color:#192438;font:15px/1.6 system-ui,sans-serif}',
    'liquid-glass-stage > * {max-width:calc(100% - 32px)}',
  ]
  if (isSelection(k))
    rules.push(
      'liquid-segmented {width:min(80%,344px);height:56px;font:16px system-ui,sans-serif}',
      'liquid-tab-bar {width:min(86%,344px);height:66px;font:13px system-ui,sans-serif}',
    )
  if (['accordion', 'accordionItem'].includes(k))
    rules.push('liquid-accordion {width:min(84%,320px);align-items:center}')
  if (['select', 'option'].includes(k)) rules.push('liquid-select {width:min(72%,224px)}')
  if (['popover', 'menu', 'dropdownMenu', 'select', 'option'].includes(k))
    rules.push(
      'liquid-glass-stage {min-height:330px;padding-bottom:94px;box-sizing:border-box;--panel-width:min(234px,78vw)}',
    )
  if (k === 'search')
    rules.push(
      'liquid-glass-stage {min-height:360px;padding-bottom:168px;box-sizing:border-box} liquid-search {width:min(84%,352px)}',
    )
  if (componentDocs[k].css) rules.push(componentDocs[k].css)
  return rules.join('\n')
}

const componentTag = (k) =>
  'liquid-' + (k === 'stage' ? 'glass-stage' : k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()))
function componentPage(k) {
  const doc = componentDocs[k]
  const tag = componentTag(k)
  // Leave the slider's own stage independent of the preview material and layout.
  const styles = sceneCSS(k).replaceAll('liquid-glass-stage', 'liquid-glass-stage.scene')
  const next = Object.keys(pages)[Object.keys(pages).indexOf(k) + 1] || 'config'
  const controls = isSelection(k)
    ? adjustmentStage(
        '<div class="param">' + adjuster('frost', '静止玻璃浓度', 1, 0.01, 0.46) + '</div>',
        'settings',
      )
    : ''
  $('article').innerHTML =
    caption(k) +
    `
    <style>#basic { ${styles} }</style>
    <div class="sectionhead"><h2 id="usage">基础用法</h2><a class="goConfig" href="#config">${icon('config')}全局配置${icon('right')}</a></div>
    ${sample('basic', '', controls)}
    <h2 id="api">API 参数</h2>
    <p class="tagname"><code>&lt;${tag}&gt;</code></p>
    ${table(['属性或方法', '说明', '类型', '内置默认值'], doc.rows)}
    <a class="next" href="#${next}">${pages[next][1]}${icon('right')}</a>`
  const scene = $('#basic .scene')
  const slider = $('#frost')
  function bind() {
    // Upgrade nested options before their connected parent reads the initial selection.
    const container = document.createElement('div')
    container.innerHTML = doc.body
    scene.replaceChildren(...container.childNodes)
    doc.init?.(scene)
    if (slider) {
      slider.value = 0.46
      scene.removeAttribute('rest-frost')
      $('#basic output').value = slider.value
    }
  }
  bind()
  const source = () => {
    const frost = scene.hasAttribute('rest-frost') ? ' rest-frost="' + slider.value + '"' : ''
    return `<liquid-glass-stage src="./background.png"${frost}>\n  ${doc.body.replaceAll('\n', '\n  ')}\n</liquid-glass-stage>`
  }
  const sync = setup('basic', source, bind, true)
  if (slider)
    slider.oninput = () => {
      scene.setAttribute('rest-frost', slider.value)
      $('#basic output').value = slider.value
      sync()
    }
}

function basicPage(k) {
  const part = samplesHTML(k, renders[k])
  const { title, tip, body, setting, next } = examples[k]
  const [key, label, max, step, value] = setting
  const colors = ['#3078ff', '#11b68d', '#8956ec', '#f38434', '#ed4885']
  const chips =
    k === 'button'
      ? '<div class="chips">染色' +
        colors
          .map(
            (c, i) =>
              `<button class="chip" value="${c}" aria-label="${['蓝色', '绿色', '紫色', '橙色', '粉色'][i]}" style="--color:${c}"></button>`,
          )
          .join('') +
        '</div>'
      : ''
  const controls = adjustmentStage(
    chips + '<div class="param">' + adjuster('tuning', label, max, step, value) + '</div>',
    'settings',
  )
  const rows = [
    ...apiRows[k],
    ...settings.map(([key, label, , max, , unit], i) => [
      key,
      label + '，0 到 ' + max + unit,
      'number',
      (localRows[k] ?? localRows.button)[i],
    ]),
  ]
  const events = ['switch', 'slider'].includes(k)
    ? [
        ['input', '用户操作使值变化时触发'],
        ['change', '用户确认更改后触发'],
      ]
    : [['click', '点击时触发']]
  $('article').innerHTML =
    caption(k) +
    `
    <div class="sectionhead"><h2 id="usage">基础用法</h2><a class="goConfig" href="#config">${icon('config')}全局配置${icon('right')}</a></div>
    ${k === 'glass' ? '<p>在浅色背景上，用高光和内外阴影突出玻璃轮廓。</p>' : ''}
    ${sample('basic', part)}
    <h2 id="tune">${title}</h2><p>${tip}</p>${sample('custom', body, controls)}
    <h2 id="api">API 参数</h2>${table(['属性', '说明', '类型', '内置默认值'], rows)}
    <h2 id="events">事件</h2>${table(['名称', '触发时机'], events)}
    <a class="next" href="#${next}">${pages[next][1]}${icon('right')}</a>`
  const base = $('#basic .scene'),
    second = $('#custom .scene')
  const format = (el) =>
    k === 'glass'
      ? cleanupCode(el).replace(/ (highlight|outer-shadow|tint|blur-radius|strength)=/g, '\n  $1=')
      : cleanupCode(el)
  const baseSource = () =>
    Array.from(base.querySelectorAll('liquid-' + k))
      .map(format)
      .join('\n')
  const sync = setup(
    'basic',
    baseSource,
    () => {
      base.innerHTML = part
    },
    true,
  )
  base.addEventListener('input', sync)
  if (k === 'button')
    $('article').onclick = (e) => {
      const b = e.target.closest('liquid-button')
      if (b) feedback('已点击「' + (b.getAttribute('aria-label') || b.textContent) + '」')
    }
  const slider = $('#tuning'),
    chipsEl = $$('.chip')
  function markChips() {
    chipsEl.forEach((b) => {
      const on = b.value === second.firstElementChild.getAttribute('tint')
      b.classList.toggle('sel', on)
      b.setAttribute('aria-pressed', on)
    })
  }
  const refresh = setup(
    'custom',
    () => format(second.firstElementChild),
    () => {
      second.innerHTML = body
      slider.value = value
      $('#custom output').value = value
      markChips()
    },
    false,
  )
  second.addEventListener('input', refresh)
  for (const b of chipsEl)
    b.onclick = () => {
      second.firstElementChild.setAttribute('tint', b.value)
      markChips()
      refresh()
    }
  slider.oninput = () => {
    second.firstElementChild.setAttribute(key, slider.value)
    $('#custom output').value = slider.value
    refresh()
  }
  markChips()
}

const layers = ['全局', '当前场景', '单个按钮']
const playgroundHTML =
  '<liquid-button spring="press">收藏</liquid-button><liquid-switch spring="press" checked aria-label="通知"></liquid-switch><liquid-glass inner-shadow="0.17" outer-shadow="0.13" tint="#ffffff" tint-opacity="0.16">Glass</liquid-glass>'
const remembered = [globalValues, {}, {}]
function configPage() {
  let active = 0
  const tabButtons = layers.map((l, i) => '<button data-layer="' + i + '">' + l + '</button>').join('')
  const controlHTML = settings
    .map(
      ([, label, , max, step], i) =>
        '<div class="param">' +
        adjuster('p' + i, label, max, step, localRows.button[i]) +
        '<button class="clear">继承</button></div>',
    )
    .join('')
  const controls =
    '<div class="configPanel"><div class="scope">' +
    tabButtons +
    '<button class="clearAll">恢复全部默认值</button></div><p class="hint"></p>' +
    adjustmentStage(controlHTML, 'params') +
    '<div class="readings"></div></div>'
  $('article').innerHTML =
    '<div class="crumb">使用指南</div><h1>全局配置</h1><p>在页面初始化时设置玻璃材质。未指定的参数沿用各组件的内置值。</p><h2 id="usage">实时预览</h2>' +
    sample('basic', playgroundHTML, controls) +
    '<h2 id="order">覆盖顺序</h2><p>每个参数单独取值，优先使用组件设置，其次是所在场景、全局设置，最后使用内置默认值。设为 <code>0</code> 会保留零值。</p><h2 id="api">内置默认值</h2>' +
    table(
      ['参数', '按钮', '开关', '玻璃面板'],
      settings.map(([key], i) => [key, ...Object.values(localRows).map((d) => d[i])]),
    ) +
    '<h2 id="init">初始化</h2><p>在引入组件库脚本后调用 <code>LiquidGlass.configure()</code>。传入 <code>null</code> 清除单项，调用 <code>LiquidGlass.reset()</code> 清空全局设置。</p><div class="source example"><pre>LiquidGlass.configure({ blurRadius: 4, strength: 20 })</pre></div>'
  const scene = $('#basic .scene'),
    ctrl = scene.firstElementChild
  const children = Array.from(scene.children)
  const params = $$('.param'),
    tabs = $$('[data-layer]')
  const makeSource = () => {
    const attributes = settings
      .filter(([key]) => scene.hasAttribute(key))
      .map(([key]) => ' ' + key + '="' + scene.getAttribute(key) + '"')
      .join('')
    return (
      '<liquid-glass-stage src="./background.png"' +
      attributes +
      '>\n  ' +
      children.map(cleanupCode).join('\n  ') +
      '\n</liquid-glass-stage>'
    )
  }
  const refresh = setup(
    'basic',
    makeSource,
    () => {
      reset()
      scene.querySelector('liquid-switch').checked = true
    },
    true,
  )
  function apply() {
    for (let i = 1; i < 3; i++) {
      const node = i === 1 ? scene : ctrl
      for (const [key, , js] of settings) {
        if (remembered[i][js] === undefined) node.removeAttribute(key)
        else node.setAttribute(key, remembered[i][js])
      }
    }
    tabs.forEach((b, i) => {
      b.classList.toggle('sel', i === active)
      b.setAttribute('aria-pressed', i === active)
    })
    $('.hint').textContent = [
      '未设置时，滑块位置参考按钮的内置值。调整后，其他示例也会继承全局设置。',
      '仅作用于上方预览区，离开此场景后不影响其他示例。',
      '仅作用于上方的「收藏」按钮，开关和面板继续继承。',
    ][active]
    params.forEach((row, i) => {
      const [key, , js, , , unit] = settings[i],
        v = remembered[active][js]
      const inherited =
        active === 2 ? (remembered[1][js] ?? globalValues[js]) : active === 1 ? globalValues[js] : undefined
      const slider = row.querySelector('liquid-slider')
      const next = v ?? inherited ?? localRows.button[i]
      if (slider.value !== next) slider.value = next
      slider.setAttribute(
        'aria-valuetext',
        v == null && inherited == null && active !== 2
          ? '各自默认，滑块起点参考按钮值 ' + next + unit
          : next + unit,
      )
      row.querySelector('output').textContent =
        v != null || inherited != null || active === 2 ? next + unit : '各自默认'
      row.querySelector('button').textContent = active === 0 ? '清除' : '继承'
      row.querySelector('button').disabled = v === undefined
      row
        .querySelector('button')
        .setAttribute('aria-label', row.querySelector('button').textContent + settings[i][1])
    })
    $('.readings').innerHTML = table(
      ['配置来源', '模糊', '折射', '高光', '厚度'],
      children.map((el, i) => [
        ['按钮', '开关', '面板'][i],
        ...settings.map(([key, , prop], n) => {
          const sources = [
            [el.getAttribute(key), '组件'],
            [scene.getAttribute(key), '场景'],
            [globalValues[prop], '全局'],
            [Object.values(localRows)[i][n], '内置'],
          ]
          const [value, from] = sources.find(([v]) => v != null)
          return value + '<small>' + from + '</small>'
        }),
      ]),
    )
    refresh()
  }
  function reset() {
    for (const layer of remembered) for (const key of Object.keys(layer)) delete layer[key]
    LiquidGlass.reset()
    apply()
  }
  $('.clearAll').onclick = reset
  tabs.forEach(
    (b, i) =>
      (b.onclick = () => {
        active = i
        apply()
      }),
  )
  params.forEach((row, i) => {
    const js = settings[i][2]
    function set(v) {
      if (v == null) delete remembered[active][js]
      else remembered[active][js] = v
      if (active === 0) LiquidGlass.configure({ [js]: v })
      apply()
    }
    row.querySelector('liquid-slider').oninput = (e) => set(+e.target.value)
    row.querySelector('button').onclick = () => set(null)
  })
  scene.addEventListener('input', refresh)
  ctrl.onclick = () => feedback('已点击收藏')
  apply()
}
function render(k) {
  page = k
  document.querySelector('article').dataset.page = k
  watchGrid.disconnect()
  $('article').onclick = null
  if (k === 'config') configPage()
  else if (examples[k]) basicPage(k)
  else componentPage(k)
  mountAdjusters()
  $$('.links a').forEach((a) =>
    a.classList.toggle('on', k === 'config' ? a.hash === '#config' : a.hash === '#button'),
  )
  $$('aside a,.quick a').forEach((a) => a.classList.toggle('active', a.hash === '#' + k))
  $('.toc').innerHTML =
    '<strong>本页目录</strong>' +
    $$('article h2')
      .map((h) => '<a href="#' + k + '/' + h.id + '">' + h.textContent + '</a>')
      .join('')
}

function mark() {
  const headings = $$('h2')
  const current = headings.filter((h) => h.getBoundingClientRect().top < 130).pop() || headings[0]
  $$('.toc a').forEach((a) => a.classList.toggle('active', a.hash === '#' + page + '/' + current.id))
}
function go(hash) {
  const [name, target] = hash.slice(1).split('/')
  const k = Object.hasOwn(pages, name) ? name : 'config'
  if (k !== page) render(k)
  $('aside').classList.remove('show')
  $('dialog').close()
  if (target && document.getElementById(target)) document.getElementById(target).scrollIntoView()
  else window.scrollTo(0, 0)
  mark()
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]')
  if (!a) return
  e.preventDefault()
  try {
    history.pushState(null, '', a.hash)
  } catch {}
  go(a.hash)
})
window.addEventListener('popstate', () => go(location.hash))
window.addEventListener('scroll', mark, { passive: true })
$('.mobile').onclick = () => $('aside').classList.toggle('show')
$('#theme').onclick = () => {
  const dark = document.documentElement.toggleAttribute('data-dark')
  $('#theme').innerHTML = icon(dark ? 'sun' : 'moon')
  mountAdjusters()
}
const dialog = $('dialog'),
  query = $('dialog input')
query.oninput = () => {
  const q = query.value.trim().toLowerCase()
  $('#results').innerHTML =
    Object.keys(pages)
      .filter((k) =>
        JSON.stringify([pages[k], componentDocs[k]?.rows, componentTag(k), apiRows[k], settings])
          .toLowerCase()
          .includes(q),
      )
      .map(link)
      .join('') || '<p>没有匹配的组件</p>'
}
$('#find').onclick = () => {
  dialog.showModal()
  query.value = ''
  query.oninput()
  query.focus()
}
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    $('#find').click()
  }
  if (e.key === 'Enter' && e.target === query) {
    e.preventDefault()
    $('#results a')?.click()
  }
})
go(location.hash)
