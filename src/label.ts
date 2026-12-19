// Ellipsis only needs horizontal clipping. Keep vertical ink free, and move
// the side clips into the existing gutters without changing the line width.
// The start gutter varies by control. The icon side always has room for 32px.
export const ellipsisStyle = (start: string) => `
  min-width:0;box-sizing:content-box;white-space:nowrap;text-overflow:ellipsis;
  overflow:clip visible;padding-inline:${start} 32px;margin-inline:-${start} -32px
`
