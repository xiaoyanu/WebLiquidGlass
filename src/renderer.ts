import { vertex, fragment } from './shaders.js'
import { createProgram, createTexture } from './gl.js'
import { createBlur } from './blur.js'
import { batchLenses, createShapeTable, shadowSize } from './merge.js'
import type { TabInk } from './tab-ink.js'

export type GlassSource = HTMLCanvasElement | HTMLImageElement | HTMLVideoElement
export type PanelLens = Lens & { canvas: HTMLCanvasElement; shapes?: Lens[] }

export interface Lens {
  layer?: 'track' | 'thumb'
  tabInk?: TabInk
  interaction?: [number, number, number]
  reflection?: number
  pressure?: boolean
  softening?: number
  magnification?: number
  frost?: number
  polish?: number
  drift?: number
  vertical?: boolean
  fill?: number
  check?: number
  // Thumb centre relative to the lens centre and edge lift (CSS px).
  rail?: [number, number]
  x: number
  y: number
  width: number
  height: number
  radius: number
  bottomRadius?: number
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

// Convert a pointer in the host's CSS pixels into coordinates on the moving lens.
export function contactAt(
  point: [number, number] | undefined,
  x: number,
  y: number,
  width: number,
  height: number,
  intensity: number,
): Lens['interaction'] {
  if (!point || !intensity) return
  return [
    Math.max(-1, Math.min(1, (2 * (point[0] - x)) / width)),
    Math.max(-1, Math.min(1, (2 * (point[1] - y)) / height)),
    intensity,
  ]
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
  const layer = gl.getUniformLocation(program, 'layer')
  const patchOrigin = gl.getUniformLocation(program, 'patchOrigin')
  const pixelScale = gl.getUniformLocation(program, 'pixelScale')
  const softening = gl.getUniformLocation(program, 'softening')
  const magnification = gl.getUniformLocation(program, 'magnification')
  gl.uniform1i(gl.getUniformLocation(program, 'underlay'), 3)
  gl.uniform1i(gl.getUniformLocation(program, 'tabLabels'), 4)
  const tabRect = gl.getUniformLocation(program, 'tabRect')
  const inkTextures = new Map<HTMLCanvasElement, { texture: WebGLTexture; version: number }>()
  const bindInk = (ink?: TabInk) => {
    if (!ink) {
      gl.uniform4f(tabRect, 0, 0, 0, 0)
      return
    }
    gl.activeTexture(gl.TEXTURE4)
    let entry = inkTextures.get(ink.canvas)
    if (!entry) {
      entry = { texture: createTexture(gl), version: -1 }
      inkTextures.set(ink.canvas, entry)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    } else gl.bindTexture(gl.TEXTURE_2D, entry.texture)
    if (entry.version !== ink.version) {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ink.canvas)
      gl.generateMipmap(gl.TEXTURE_2D)
      entry.version = ink.version
    }
    gl.activeTexture(gl.TEXTURE1)
    gl.uniform4f(tabRect, ink.x, ink.y, ink.width, ink.height)
  }
  let patch: WebGLTexture | null = null
  let patchWidth = 0,
    patchHeight = 0
  const releasePatch = () => {
    if (patch) gl.deleteTexture(patch)
    patchWidth = patchHeight = 0
    patch = null
  }
  // Refract only the pixels already drawn under a lifted thumb. Reuse the
  // same small allocation for every control, without reading back to the CPU.
  const captureTrack = (l: Lens, sx: number, sy: number) => {
    const left = Math.max(0, Math.floor(l.x * sx) - 2)
    const bottom = Math.max(0, canvas.height - Math.ceil((l.y + l.height) * sy) - 2)
    const w = Math.min(canvas.width, Math.ceil((l.x + l.width) * sx) + 2) - left
    const h = Math.min(canvas.height, canvas.height - Math.floor(l.y * sy) + 2) - bottom
    // A shadow may still be visible after its entire lens has left the stage.
    if (w <= 0 || h <= 0) return false
    gl.activeTexture(gl.TEXTURE3)
    if (!patch) patch = createTexture(gl)
    if (w > patchWidth || h > patchHeight || !patchWidth) {
      patchWidth = Math.max(patchWidth, Math.min(maxTexture, Math.ceil(w / 64) * 64))
      patchHeight = Math.max(patchHeight, Math.min(maxTexture, Math.ceil(h / 64) * 64))
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8,
        patchWidth,
        patchHeight,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      )
    }
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, left, bottom, w, h)
    gl.uniform4f(patchOrigin, left, bottom, w, h)
    gl.uniform2f(pixelScale, sx, -sy)
    gl.uniform1f(softening, l.softening ?? 0)
    gl.uniform1f(magnification, l.magnification ?? 0)
    gl.activeTexture(gl.TEXTURE1)
    return true
  }
  const backdrop = gl.getUniformLocation(program, 'backdrop')
  const panelPass = gl.getUniformLocation(program, 'panelPass')
  let blur: ReturnType<typeof createBlur> | undefined
  const rect = gl.getUniformLocation(program, 'rect')
  const lens = gl.getUniformLocation(program, 'singleLens')
  const bottomRadius = gl.getUniformLocation(program, 'bottomRadius')
  const light = gl.getUniformLocation(program, 'singleLight')
  const tint = gl.getUniformLocation(program, 'singleTint')
  const dropShadow = gl.getUniformLocation(program, 'dropShadow')
  const stageSize = gl.getUniformLocation(program, 'stageSize')
  const crop = gl.getUniformLocation(program, 'crop')
  const maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE)
  const singleInteraction = gl.getUniformLocation(program, 'singleInteraction')
  const material = gl.getUniformLocation(program, 'material')
  const control = gl.getUniformLocation(program, 'control')
  const rail = gl.getUniformLocation(program, 'rail')
  const ripple = gl.getUniformLocation(program, 'ripple')
  const vertical = gl.getUniformLocation(program, 'vertical')
  const shapeRange = gl.getUniformLocation(program, 'shapeRange')
  const shapeTable = createShapeTable(gl, program)
  const setLens = (l: Lens, offset: number, count: number) => {
    gl.uniform2i(shapeRange, offset, count)
    gl.uniform3f(singleInteraction, ...(l.interaction ?? [0, 0, 0]))
    gl.uniform2f(material, l.reflection ?? 0, l.pressure ? 1 : 0)
    gl.uniform2f(rail, ...(l.rail ?? [0, 0]))
    const radians = (l.lightAngle * Math.PI) / 180
    gl.uniform4f(rect, l.x, l.y, l.width, l.height)
    gl.uniform4f(lens, l.radius, l.strength, l.thickness, l.dispersion)
    gl.uniform1f(bottomRadius, l.bottomRadius ?? l.radius)
    gl.uniform4f(light, Math.sin(radians), -Math.cos(radians), l.highlight, l.innerShadow)
  }
  const shadow = (l: Lens, offset: number, count: number) => {
    setLens(l, offset, count)
    gl.uniform2f(dropShadow, shadowSize(l), l.outerShadow)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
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
    render(
      width: number,
      height: number,
      sw: number,
      sh: number,
      lenses: Lens[],
      panels: PanelLens[],
      wave?: [number, number, number],
    ) {
      const visible = lenses.filter((l) => {
        const pad = 3 * shadowSize(l) + 2 * l.merge + (l.rail?.[1] ?? 0)
        return (
          (l.tabInk || l.check || l.blur || l.reflection || l.pressure ||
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
      for (const [canvas, entry] of inkTextures) {
        if (sw && sh && visible.some(l => l.tabInk?.canvas === canvas)) continue
        gl.deleteTexture(entry.texture)
        inkTextures.delete(canvas)
      }
      const radii = new Set(visible.map((l) => l.blur).filter(Boolean))
      for (const panel of panels) if (panel.blur) radii.add(panel.blur)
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
        releasePatch()
        shapeTable.dispose()
        gl.clear(gl.COLOR_BUFFER_BIT)
        return
      }
      gl.useProgram(program)
      gl.uniform1i(layer, 0)
      if (patch && !visible.some((l) => l.layer === 'thumb')) releasePatch()
      const { batches, members } = batchLenses(visible)
      let panelOffset = members.length
      for (const panel of panels) if (panel.shapes) members.push(...panel.shapes)
      shapeTable.upload(members)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      const ratio = width / height / (sw / sh)
      gl.uniform2f(stageSize, width, height)
      gl.uniform3f(ripple, ...(wave ?? [0, 0, -1]))
      gl.uniform2f(crop, Math.min(1, ratio), Math.min(1, 1 / ratio))
      // Paint each top-layer surface into the lower left of the drawing
      // buffer before the normal backdrop overwrites it. Keep stage-space
      // texture coordinates, including when the popup extends past the stage.
      if (panels.length) gl.uniform1i(panelPass, 1)
      for (const panel of panels) {
        const target = panel.canvas
        const sx = canvas.width / Math.max(width, panel.width)
        const sy = canvas.height / Math.max(height, panel.height)
        const w = Math.max(1, Math.round(panel.width * sx))
        const h = Math.max(1, Math.round(panel.height * sy))
        if (target.width !== w) target.width = w
        if (target.height !== h) target.height = h
        gl.viewport(0, 0, w, h)
        gl.clear(gl.COLOR_BUFFER_BIT)
        const soft = blur?.texture(panel.blur)
        if (soft) gl.bindTexture(gl.TEXTURE_2D, soft)
        gl.uniform1i(blurEnabled, soft ? 1 : 0)
        const count = panel.shapes?.length ?? 0
        setLens(panel, panelOffset, count)
        panelOffset += count
        gl.uniform4fv(tint, panel.tint)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        const ctx = target.getContext('2d')!
        ctx.globalCompositeOperation = 'copy'
        ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h)
      }
      if (panels.length) {
        gl.uniform1i(panelPass, 0)
        gl.viewport(0, 0, canvas.width, canvas.height)
      }
      gl.uniform4f(rect, 0, 0, width, height)
      gl.uniform2f(rail, 0, 0)
      gl.uniform1i(backdrop, 1)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      gl.uniform1i(backdrop, 0)
      // Stage shadows sit under the lenses. The movable indicators cast their
      // much smaller shadows onto the rails already drawn on those lenses.
      if (batches.some(({ lens }) => lens.outerShadow && lens.layer !== 'thumb')) {
        gl.enable(gl.BLEND)
        gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
        for (const { lens: l, offset, count } of batches) {
          if (l.outerShadow && l.layer !== 'thumb') shadow(l, offset, count)
        }
        gl.disable(gl.BLEND)
        gl.uniform2f(dropShadow, 0, 0)
      }
      for (const { lens: l, offset, count } of batches) {
        const isThumb = l.layer === 'thumb'
        const overlay = isThumb || (l.layer === 'track' && !count)
        // A clear indicator can still reflect light when refraction is disabled.
        const lifted =
          isThumb &&
          (l.tabInk || l.check || (l.tint[3] < 1 &&
            ((l.strength > 0 && l.thickness > 0) || l.highlight || l.innerShadow || l.softening)))
        if (isThumb && l.outerShadow) {
          gl.enable(gl.BLEND)
          gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
          shadow(l, offset, count)
          gl.uniform2f(dropShadow, 0, 0)
          gl.disable(gl.BLEND)
        }
        if (lifted && !captureTrack(l, canvas.width / width, canvas.height / height)) continue
        // A lifted slider or checkbox can follow a travelling tab lens in the
        // same frame. Clear the tab texture for every non-tab lens so labels
        // never leak into another local background layer.
        bindInk(lifted ? l.tabInk : undefined)
        gl.uniform1i(layer, lifted ? 2 : overlay ? 1 : 0)
        if (overlay) {
          gl.enable(gl.BLEND)
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        }
        const soft = blur?.texture(l.blur)
        if (soft) gl.bindTexture(gl.TEXTURE_2D, soft)
        gl.uniform1i(blurEnabled, soft ? 1 : 0)
        setLens(l, offset, count)
        if (overlay) {
          gl.uniform4f(control, l.frost ?? 0, l.polish ?? 0, l.drift ?? 0, (isThumb ? l.check : l.fill) ?? 0)
          gl.uniform1i(vertical, l.vertical ? 1 : 0)
        }
        gl.uniform4fv(tint, l.tint)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        if (overlay) gl.disable(gl.BLEND)
      }
    },
    dispose() {
      for (const { texture } of inkTextures.values()) gl.deleteTexture(texture)
      inkTextures.clear()
      releasePatch()
      shapeTable.dispose()
      blur?.dispose()
      gl.deleteTexture(texture)
      gl.deleteProgram(program)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
