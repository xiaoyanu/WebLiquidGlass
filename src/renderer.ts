import { vertex, fragment } from './shaders.js'
import { createProgram, createTexture } from './gl.js'
import { createBlur } from './blur.js'
import { batchLenses, createShapeTable, shadowSize } from './merge.js'

export type GlassSource = HTMLCanvasElement | HTMLImageElement | HTMLVideoElement

export interface Lens {
  x: number
  y: number
  width: number
  height: number
  radius: number
  strength: number
  thickness: number
  blur: number
  dispersion: number
  lightAngle: number
  highlight: number
  innerShadow: number
  outerShadow: number
  merge: number
  group: string
  tint: [number, number, number, number]
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
  })
  if (!gl) throw new Error('WebGL2 is unavailable')
  const program = createProgram(gl, vertex, fragment)
  gl.useProgram(program)
  const texture = createTexture(gl)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.uniform1i(gl.getUniformLocation(program, 'blurredScene'), 1)
  const blurEnabled = gl.getUniformLocation(program, 'blurEnabled')
  const backdrop = gl.getUniformLocation(program, 'backdrop')
  let blur: ReturnType<typeof createBlur> | undefined
  const rect = gl.getUniformLocation(program, 'rect')
  const lens = gl.getUniformLocation(program, 'singleLens')
  const light = gl.getUniformLocation(program, 'singleLight')
  const tint = gl.getUniformLocation(program, 'singleTint')
  const dropShadow = gl.getUniformLocation(program, 'dropShadow')
  const stageSize = gl.getUniformLocation(program, 'stageSize')
  const crop = gl.getUniformLocation(program, 'crop')
  const maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE)
  const shapeRange = gl.getUniformLocation(program, 'shapeRange')
  const shapeTable = createShapeTable(gl, program)
  const setLens = (l: Lens, offset: number, count: number) => {
    gl.uniform2i(shapeRange, offset, count)
    const radians = (l.lightAngle * Math.PI) / 180
    gl.uniform4f(rect, l.x, l.y, l.width, l.height)
    gl.uniform4f(lens, l.radius, l.strength, l.thickness, l.dispersion)
    gl.uniform4f(light, Math.sin(radians), -Math.cos(radians), l.highlight, l.innerShadow)
  }
  return {
    upload(source: GlassSource, width: number, height: number) {
      if (Math.max(width, height) > maxTexture)
        throw new Error('Background exceeds WebGL2 texture limit')
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
      blur?.invalidate()
    },
    render(width: number, height: number, sw: number, sh: number, lenses: Lens[]) {
      const visible = lenses.filter((l) => {
        const pad = 3 * shadowSize(l) + 2 * l.merge
        return (
          (l.blur ||
            (l.strength && l.thickness) ||
            l.highlight ||
            l.innerShadow ||
            l.outerShadow ||
            l.tint[3]) &&
          l.x < width + pad &&
          l.y < height + pad &&
          l.x + l.width > -pad &&
          l.y + l.height > -pad
        )
      })
      const radii = new Set(visible.map((l) => l.blur).filter(Boolean))
      gl.activeTexture(gl.TEXTURE0)
      if (sw && sh && radii.size) {
        blur ??= createBlur(gl, texture)
        blur.prepare(radii, width, height, sw, sh)
      } else {
        blur?.dispose()
        blur = undefined
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, canvas.width, canvas.height)
      if (!sw || !sh) {
        shapeTable.dispose()
        gl.clear(gl.COLOR_BUFFER_BIT)
        return
      }
      gl.useProgram(program)
      const { batches, members } = batchLenses(visible)
      shapeTable.upload(members)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      const ratio = width / height / (sw / sh)
      gl.uniform2f(stageSize, width, height)
      gl.uniform2f(crop, Math.min(1, ratio), Math.min(1, 1 / ratio))
      gl.uniform4f(rect, 0, 0, width, height)
      gl.uniform1i(backdrop, 1)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      gl.uniform1i(backdrop, 0)
      // All cast shadows lie below all lenses. Multiply the existing stage
      // colour and preserve alpha, including where two shadows intersect.
      if (batches.some(({ lens }) => lens.outerShadow)) {
        gl.enable(gl.BLEND)
        gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
        for (const { lens: l, offset, count } of batches) {
          if (!l.outerShadow) continue
          setLens(l, offset, count)
          gl.uniform2f(dropShadow, shadowSize(l), l.outerShadow)
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        }
        gl.disable(gl.BLEND)
        gl.uniform2f(dropShadow, 0, 0)
      }
      for (const { lens: l, offset, count } of batches) {
        const soft = blur?.texture(l.blur)
        if (soft) gl.bindTexture(gl.TEXTURE_2D, soft)
        gl.uniform1i(blurEnabled, soft ? 1 : 0)
        setLens(l, offset, count)
        gl.uniform4fv(tint, l.tint)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
    },
    dispose() {
      shapeTable.dispose()
      blur?.dispose()
      gl.deleteTexture(texture)
      gl.deleteProgram(program)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
