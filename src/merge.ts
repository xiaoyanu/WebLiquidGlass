import type { Lens } from './renderer.js'

export function shadowSize(lens: Lens) {
  return lens.outerShadow ? Math.min(18, Math.max(3, Math.min(lens.width, lens.height) * 0.06)) : 0
}

function nearby(a: Lens, b: Lens) {
  if (a.group !== b.group || a.blur !== b.blur) return false
  const reach = 2 * Math.min(a.merge, b.merge) + 3 * (shadowSize(a) + shadowSize(b))
  return (
    a.x < b.x + b.width + reach &&
    b.x < a.x + a.width + reach &&
    a.y < b.y + b.height + reach &&
    b.y < a.y + a.height + reach
  )
}

// Only neighbours with a shared blur texture need the smooth-distance shader.
// Keep connected chains together even if the middle lens comes last in DOM order.
export function batchLenses(visible: Lens[]) {
  const pending = new Set(visible.filter((lens) => lens.merge > 0))
  const members: Lens[] = []
  const batches = []
  for (const first of visible) {
    if (first.merge && !pending.delete(first)) continue
    const group = [first]
    if (first.merge) {
      for (const a of group) {
        for (const b of pending) {
          if (!nearby(a, b)) continue
          group.push(b)
          pending.delete(b)
        }
      }
    }
    if (group.length === 1) {
      batches.push({ lens: first, offset: 0, count: 0 })
      continue
    }
    const offset = members.length
    let left = first.x,
      top = first.y,
      right = first.x + first.width,
      bottom = first.y + first.height
    let distance = 0,
      shadow = 0
    for (const item of group) {
      members.push(item)
      left = Math.min(left, item.x)
      top = Math.min(top, item.y)
      right = Math.max(right, item.x + item.width)
      bottom = Math.max(bottom, item.y + item.height)
      distance = Math.max(distance, item.merge)
      shadow = Math.max(shadow, item.outerShadow)
    }
    // A polynomial smooth minimum can extend beyond both source boxes.
    const pad = distance * Math.min(2, (group.length - 1) * 0.5) + 1
    const lens = {
      ...first,
      x: left - pad,
      y: top - pad,
      width: right - left + pad * 2,
      height: bottom - top + pad * 2,
      outerShadow: shadow,
    }
    batches.push({ lens, offset, count: group.length })
  }
  return { batches, members }
}

// Six RGBA32F texels per lens. This is a read-only data texture, so WebGL2
// needs no float framebuffer extension or fixed-size shader uniform arrays.
export function createShapeTable(gl: WebGL2RenderingContext, program: WebGLProgram) {
  gl.uniform1i(gl.getUniformLocation(program, 'shapes'), 2)
  let texture: WebGLTexture | null = null
  let data = new Float32Array(0)
  const dispose = () => {
    if (!texture) return
    gl.deleteTexture(texture)
    texture = null
    data = new Float32Array(0)
  }
  return {
    upload(members: Lens[]) {
      if (!members.length) return dispose()
      gl.activeTexture(gl.TEXTURE2)
      if (!texture) {
        texture = gl.createTexture()
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      } else gl.bindTexture(gl.TEXTURE_2D, texture)
      if (data.length < members.length * 24) {
        if (members.length > gl.getParameter(gl.MAX_TEXTURE_SIZE))
          throw new Error('Too many merging glass elements')
        data = new Float32Array(members.length * 24)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 6, members.length, 0, gl.RGBA, gl.FLOAT, null)
      }
      let i = 0
      for (const l of members) {
        const radians = (l.lightAngle * Math.PI) / 180
        data.set(
          [
            l.x + l.width / 2,
            l.y + l.height / 2,
            l.width / 2,
            l.height / 2,
            l.radius,
            l.strength,
            l.thickness,
            l.dispersion,
            Math.sin(radians),
            -Math.cos(radians),
            l.highlight,
            l.innerShadow,
            ...l.tint,
            l.merge,
            shadowSize(l),
            l.outerShadow,
            l.reflection ?? 0,
            ...(l.interaction ?? [0, 0, 0]),
            l.pressure ? 1 : 0,
          ],
          i,
        )
        i += 24
      }
      // The fourth component is geometry or material data, never pixel alpha.
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 6, members.length, gl.RGBA, gl.FLOAT, data)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    },
    dispose,
  }
}
