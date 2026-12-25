import { inputFocusShadow } from './input.js'

export const searchStyle = `
  :host {display:inline-block;position:relative;vertical-align:top;width:28rem;max-width:100%;height:48px;
    color:var(--surface-color,inherit);font-size:16px;-webkit-tap-highlight-color:transparent}
  :host([hidden]), [hidden] {display:none!important}
  :host([open]),:host(:focus-within) {z-index:2}
  * {box-sizing:border-box}
  .body,.drops {position:absolute;inset:0;border-radius:24px}
  .body {overflow:clip;inset-block-end:auto}
  .body,.drops button {background:var(--surface-fallback,color-mix(in srgb,currentColor 10%,transparent))}
  :host(:not([data-painted])[data-apart]) .body {inset-inline-end:var(--room)}
  :host([data-painted]) .body {inset-inline-end:var(--pull);height:calc(48px + var(--depth));background:none}
  liquid-input {display:block;width:100%;--surface-fallback:transparent}
  liquid-input::part(field) {box-shadow:none;padding-inline:16px 12px}
  .body:has(input:focus) {box-shadow:${inputFocusShadow}}
  :host([data-painted]) .body[data-joining] {box-shadow:none}
  input {font:inherit;letter-spacing:inherit;text-overflow:ellipsis}
  input::-webkit-search-cancel-button {appearance:none;display:none}
  svg {width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;
    stroke-linecap:round;opacity:.9;pointer-events:none}
  button {display:inline-flex;align-items:center;justify-content:center;border:0;color:inherit;
    font:inherit;font-size:13px;cursor:pointer;white-space:nowrap;border-radius:999px;
    height:29px;padding:0 12px;background:color-mix(in srgb,currentColor 13%,transparent);
    touch-action:manipulation}
  button:focus-visible {outline:2px solid currentColor;outline-offset:-2px}
  button:active {background:color-mix(in srgb,currentColor 26%,transparent)}
  .erase {width:30px;height:30px;padding:0}
  .scope {gap:5px;max-width:35%;padding-inline:10px;overflow:hidden;text-overflow:ellipsis}
  .scope:after {content:'×';font-size:16px;opacity:.75}
  .overlay {position:absolute;top:0;height:48px;overflow:hidden;white-space:pre;pointer-events:none}
  .hint,.prompt {display:flex;align-items:center;position:absolute;inset:0;opacity:.62}
  .hint span:first-child {visibility:hidden}
  .prompt {visibility:hidden;gap:40px;opacity:.72;mask-image:linear-gradient(to right,transparent,#000 10px,#000 calc(100% - 10px),transparent)}
  .prompt span {flex:none}
  [part=panel] {padding:0 6px 6px}
  :host(:not([data-painted])) [part=panel][inert] {display:none}
  :host([data-painted]) [part=panel] {opacity:var(--reveal)}
  [part=panel]:before {content:'';display:block;height:1px;margin:0 10px;background:currentColor;opacity:.2}
  .filters {display:flex;gap:6px;overflow:auto;scrollbar-width:none;padding:9px 7px 4px}
  .filters:empty,[role=status]:empty {display:none}
  [role=status] {font-size:14px;opacity:.8;text-align:center;padding:13px 8px}
  #results {position:relative;overflow:auto;overscroll-behavior:contain;max-height:var(--results-height,min(288px,46svh));
    margin-top:4px;scrollbar-width:thin}
  [role=option] {display:flex;align-items:center;position:relative;gap:12px;cursor:pointer;
    height:54px;padding:5px 12px;font-size:15px;line-height:1.35;user-select:none;touch-action:manipulation}
  [role=option][aria-disabled=true] {opacity:.48;cursor:default}
  [role=option] span,small {white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  [role=option] span {flex:1}
  img {height:38px;width:54px;object-fit:cover;border-radius:10px;flex:none}
  small {display:block;opacity:.75;font-size:12px}
  [role=option]>small {max-width:28%}
  [part=highlight] {position:absolute;inset:0 0 auto;border-radius:17px;height:54px;
    pointer-events:none;background:var(--menu-highlight,#2467da18)}
  .drops {pointer-events:none}
  :host(:not([data-painted])) .drops[inert] {visibility:hidden}
  .drops button {position:absolute;top:0;width:48px;height:48px;padding:0;pointer-events:auto;font-size:16px}
  :host([data-painted]) .drops button {background:none;opacity:var(--icon,0);
    transform:translateX(var(--shift,0px)) scale(calc(.45 + .55 * var(--icon,0)))}
  :host([data-painted]) .drops button:not([data-ready]) {pointer-events:none;visibility:hidden}
  :host([data-painted]) .drops button:active {background:#ffffff26}
  :host([data-painted]) .drops[inert] button {pointer-events:none}
  ::slotted(svg) {width:22px;height:22px;pointer-events:none}
  @media(hover:hover) {
    button:enabled:hover {background:color-mix(in srgb,currentColor 22%,transparent)}
    :host([data-painted]) .drops button:hover {background:color-mix(in srgb,currentColor 12%,transparent)}
  }
  @media(prefers-reduced-motion:no-preference) {
    button {transition:background-color .14s,scale .14s}
    button:active {scale:.94}
    .body {transition:box-shadow .15s}
    [part=highlight] {transition:transform 155ms cubic-bezier(.22,.9,.3,1)}
    .body:has(.prompt[data-flow]) input:enabled::placeholder {color:transparent;text-shadow:none}
    .body:has(input:enabled:placeholder-shown) .prompt[data-flow] {visibility:visible}
    .body:has(input:enabled:placeholder-shown) .prompt[data-flow] span {animation:flow var(--duration) linear infinite}
    .prompt:dir(rtl) {--travel:calc(100% + 40px)}
  }
  @keyframes flow {to {transform:translateX(var(--travel,calc(-100% - 40px)))}}
  @media(forced-colors:active) {
    .body,.drops button,[part=highlight] {outline:1px solid ButtonText;outline-offset:-2px}
    .body:has(input:focus) {outline:2px solid Highlight}
  }
`
