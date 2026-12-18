import { createProgram, createTexture } from './gl.js'

// Both offscreen passes keep source row zero at v=0. Only the final canvas flips Y.
const vertex = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`

const fragment = `#version 300 es
precision highp float;
uniform sampler2D source;
uniform float level;
uniform vec2 crop;
uniform vec2 axis;
uniform vec2 taps[9]; // distance, normalized weight
uniform int count;
in vec2 uv;
out vec4 color;

void main() {
  vec2 p = (uv - 0.5) * crop + 0.5;
  color = textureLod(source, p, level) * taps[0].y;
  for (int i = 1; i < count; ++i) {
    vec2 offset = axis * taps[i].x;
    color += (textureLod(source, p + offset, level)
            + textureLod(source, p - offset, level)) * taps[i].y;
  }
}`

// Combine adjacent samples with hardware linear interpolation. With sigma <= 5
// a three-sigma kernel needs at most eight pairs on either side of the centre.
function kernel(sigma: number) {
  const taps = [0, 1]
  const weight = (x: number) => Math.exp(-0.5 * (x / sigma) ** 2)
  let total = 1
  for (let x = 1; x <= Math.ceil(3 * sigma); x += 2) {
    const a = weight(x)
    const b = weight(x + 1)
    if (a + b < 1e-8) break
    taps.push(x + b / (a + b), a + b)
    total += 2 * (a + b)
  }
  for (let i = 1; i < taps.length; i += 2) taps[i] /= total
  return new Float32Array(taps)
}

function createTarget(gl: WebGL2RenderingContext) {
  const texture = createTexture(gl)
  const framebuffer = gl.createFramebuffer()!
  let width = 0
  let height = 0
  return {
    texture,
    bind(w: number, h: number) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
      if (width === w && height === h) return
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw new Error('Unable to allocate WebGL2 blur framebuffer')
      width = w
      height = h
    },
    dispose() {
      gl.deleteFramebuffer(framebuffer)
      gl.deleteTexture(texture)
    },
  }
}

export function createBlur(gl: WebGL2RenderingContext, source: WebGLTexture) {
  const program = createProgram(gl, vertex, fragment)
  const location = (name: string) => gl.getUniformLocation(program, name)
  const level = location('level')
  const crop = location('crop')
  const axis = location('axis')
  const count = location('count')
  const taps = location('taps[0]')
  const horizontal = createTarget(gl)
  const results = new Map<number, ReturnType<typeof createTarget>>()
  let mipmaps = false
  let dirty = true
  let size = ''

  return {
    invalidate() {
      mipmaps = false
      dirty = true
    },
    prepare(radii: Set<number>, width: number, height: number, sw: number, sh: number) {
      const key = [width, height, gl.drawingBufferWidth, gl.drawingBufferHeight].join(',')
      const refresh = dirty || key !== size
      const scale = Math.min(sw / width, sh / height)
      const density = gl.drawingBufferWidth / width
      // Reassign outgoing targets to new radii during slider changes.
      const spare = []
      for (const [radius, target] of results) {
        if (!radii.has(radius)) {
          results.delete(radius)
          spare.push(target)
        }
      }
      while (results.size + spare.length > radii.size) spare.pop()!.dispose()
      gl.useProgram(program)
      for (const radius of radii) {
        if (!refresh && results.has(radius)) continue
        const target = results.get(radius) ?? spare.pop() ?? createTarget(gl)
        results.set(radius, target)
        // Downsample large kernels using the source mip chain. Keep the same
        // CSS-pixel footprint regardless of DPR or object-fit: cover cropping.
        const lod = Math.max(0, Math.ceil(Math.log2(scale / Math.min(density, 5 / radius))))
        if (lod > 0 && !mipmaps) {
          gl.bindTexture(gl.TEXTURE_2D, source)
          gl.generateMipmap(gl.TEXTURE_2D)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST)
          mipmaps = true
        }
        const resolution = scale / 2 ** lod
        const w = Math.max(1, Math.round(width * resolution))
        const h = Math.max(1, Math.round(height * resolution))
        const weights = kernel(radius * resolution)
        gl.uniform2fv(taps, weights)
        gl.uniform1i(count, weights.length / 2)
        gl.viewport(0, 0, w, h)
        horizontal.bind(w, h)
        gl.bindTexture(gl.TEXTURE_2D, source)
        gl.uniform1f(level, lod)
        gl.uniform2f(crop, (width * scale) / sw, (height * scale) / sh)
        gl.uniform2f(axis, 2 ** lod / sw, 0)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        target.bind(w, h)
        gl.bindTexture(gl.TEXTURE_2D, horizontal.texture)
        gl.uniform1f(level, 0)
        gl.uniform2f(crop, 1, 1)
        gl.uniform2f(axis, 0, 1 / h)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      dirty = false
      size = key
    },
    texture(radius: number) {
      return results.get(radius)?.texture
    },
    dispose() {
      horizontal.dispose()
      for (const target of results.values()) target.dispose()
      gl.deleteProgram(program)
    },
  }
}
