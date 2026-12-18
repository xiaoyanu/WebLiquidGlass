import { vertex, fragment } from './shaders.js'

export type GlassSource = HTMLCanvasElement | HTMLImageElement | HTMLVideoElement

export interface Lens {
  x: number
  y: number
  width: number
  height: number
  radius: number
  strength: number
  thickness: number
}

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader)
    gl.deleteShader(shader)
    throw new Error('WebGL2 shader: ' + log)
  }
  return shader
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
  })
  if (!gl) throw new Error('WebGL2 is unavailable')
  const program = gl.createProgram()!
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = compile(gl, type, source)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program)
    gl.deleteProgram(program)
    throw new Error('WebGL2 program: ' + log)
  }
  gl.useProgram(program)
  const texture = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE)
  const rect = gl.getUniformLocation(program, 'rect')
  const lens = gl.getUniformLocation(program, 'lens')
  const stageSize = gl.getUniformLocation(program, 'stageSize')
  const crop = gl.getUniformLocation(program, 'crop')
  const maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE)
  return {
    upload(source: GlassSource, width: number, height: number) {
      if (Math.max(width, height) > maxTexture)
        throw new Error('Background exceeds WebGL2 texture limit')
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    },
    render(width: number, height: number, aspect: number, lenses: Lens[]) {
      gl.viewport(0, 0, canvas.width, canvas.height)
      if (!aspect) {
        gl.clear(gl.COLOR_BUFFER_BIT)
        return
      }
      const ratio = width / height / aspect
      gl.uniform2f(stageSize, width, height)
      gl.uniform2f(crop, Math.min(1, ratio), Math.min(1, 1 / ratio))
      gl.uniform4f(rect, 0, 0, width, height)
      gl.uniform3f(lens, 0, 0, 0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      for (const l of lenses) {
        if (
          !l.strength ||
          !l.thickness ||
          l.width <= 0 ||
          l.height <= 0 ||
          l.x >= width ||
          l.y >= height ||
          l.x + l.width <= 0 ||
          l.y + l.height <= 0
        )
          continue
        gl.uniform4f(rect, l.x, l.y, l.width, l.height)
        gl.uniform3f(lens, l.radius, l.strength, l.thickness)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
    },
    dispose() {
      gl.deleteTexture(texture)
      gl.deleteProgram(program)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
