/** A WebGL stand-in that counts draws and checks every matrix it is handed. */
export function fakeGL() {
  const log = {
    draws: 0,
    scissors: [] as number[][],
    badMatrix: 0,
    buffersMade: 0,
    buffersDeleted: 0,
    programsDeleted: 0,
  };
  let id = 0;
  const consts: Record<string, number> = {
    TRIANGLES: 4,
    LINES: 1,
    POINTS: 0,
    ARRAY_BUFFER: 34962,
    ELEMENT_ARRAY_BUFFER: 34963,
    STATIC_DRAW: 35044,
    DYNAMIC_DRAW: 35048,
    FLOAT: 5126,
    UNSIGNED_SHORT: 5123,
    VERTEX_SHADER: 35633,
    FRAGMENT_SHADER: 35632,
    COMPILE_STATUS: 35713,
    LINK_STATUS: 35714,
    ACTIVE_UNIFORMS: 35718,
    DEPTH_TEST: 2929,
    BLEND: 3042,
    SCISSOR_TEST: 3089,
    COLOR_BUFFER_BIT: 16384,
    DEPTH_BUFFER_BIT: 256,
    SRC_ALPHA: 770,
    ONE_MINUS_SRC_ALPHA: 771,
  };
  const impl: Record<string, unknown> = {
    ...consts,
    createShader: () => ({ id: id++ }),
    createProgram: () => ({ id: id++ }),
    createBuffer: () => {
      log.buffersMade++;
      return { id: id++ };
    },
    deleteBuffer: () => log.buffersDeleted++,
    deleteProgram: () => log.programsDeleted++,
    getShaderParameter: () => true,
    getProgramParameter: (_: unknown, p: number) =>
      p === consts.ACTIVE_UNIFORMS ? 0 : true,
    getAttribLocation: () => 0,
    getUniformLocation: () => ({}),
    isContextLost: () => false,
    drawElements: () => log.draws++,
    drawArrays: () => log.draws++,
    scissor: (...a: number[]) => log.scissors.push(a),
    uniformMatrix4fv: (_: unknown, __: boolean, m: Float32Array) => {
      if (!Array.from(m).every(Number.isFinite)) log.badMatrix++;
    },
  };
  const gl = new Proxy(impl, {
    get: (t, k: string) => (k in t ? t[k] : () => undefined),
  }) as unknown as WebGLRenderingContext;
  return { gl, log };
}
