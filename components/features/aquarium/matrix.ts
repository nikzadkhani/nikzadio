/**
 * A tiny OpenGL 1.x style matrix stack, the same calls the 2021 JOGL code
 * made (glPushMatrix, glTranslatef, glRotatef, glScalef). Matrices are
 * column-major 4x4, like glLoadMatrixf, so element (row r, column c) lives at
 * index c * 4 + r.
 */

export type Mat4 = Float32Array;

const DEG = Math.PI / 180;

export function identity(out: Mat4 = new Float32Array(16)): Mat4 {
  out.fill(0);
  out[0] = out[5] = out[10] = out[15] = 1;
  return out;
}

/** out = a · b. Safe when out aliases a or b. */
export function multiply(
  a: Mat4,
  b: Mat4,
  out: Mat4 = new Float32Array(16)
): Mat4 {
  const a00 = a[0],
    a01 = a[1],
    a02 = a[2],
    a03 = a[3];
  const a10 = a[4],
    a11 = a[5],
    a12 = a[6],
    a13 = a[7];
  const a20 = a[8],
    a21 = a[9],
    a22 = a[10],
    a23 = a[11];
  const a30 = a[12],
    a31 = a[13],
    a32 = a[14],
    a33 = a[15];
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4],
      b1 = b[c * 4 + 1],
      b2 = b[c * 4 + 2],
      b3 = b[c * 4 + 3];
    out[c * 4] = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
    out[c * 4 + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
    out[c * 4 + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
    out[c * 4 + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
  }
  return out;
}

export function translation(
  x: number,
  y: number,
  z: number,
  out: Mat4 = new Float32Array(16)
): Mat4 {
  identity(out);
  out[12] = x;
  out[13] = y;
  out[14] = z;
  return out;
}

export function scaling(
  x: number,
  y: number,
  z: number,
  out: Mat4 = new Float32Array(16)
): Mat4 {
  identity(out);
  out[0] = x;
  out[5] = y;
  out[10] = z;
  return out;
}

/** glRotatef(deg, x, y, z): rotation by deg degrees about the axis (x, y, z). */
export function rotation(
  deg: number,
  x: number,
  y: number,
  z: number,
  out: Mat4 = new Float32Array(16)
): Mat4 {
  const l = Math.hypot(x, y, z) || 1;
  x /= l;
  y /= l;
  z /= l;
  const c = Math.cos(deg * DEG),
    s = Math.sin(deg * DEG),
    t = 1 - c;
  out[0] = t * x * x + c;
  out[1] = t * x * y + s * z;
  out[2] = t * x * z - s * y;
  out[3] = 0;
  out[4] = t * x * y - s * z;
  out[5] = t * y * y + c;
  out[6] = t * y * z + s * x;
  out[7] = 0;
  out[8] = t * x * z + s * y;
  out[9] = t * y * z - s * x;
  out[10] = t * z * z + c;
  out[11] = 0;
  out[12] = 0;
  out[13] = 0;
  out[14] = 0;
  out[15] = 1;
  return out;
}

/** gluPerspective(fovy, aspect, near, far). */
export function perspective(
  fovyDeg: number,
  aspect: number,
  near: number,
  far: number,
  out: Mat4 = new Float32Array(16)
): Mat4 {
  const f = 1 / Math.tan((fovyDeg * DEG) / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

/** General 4x4 inverse. Returns null if the matrix is singular. */
export function invert(m: Mat4, out: Mat4 = new Float32Array(16)): Mat4 | null {
  const a00 = m[0],
    a01 = m[1],
    a02 = m[2],
    a03 = m[3];
  const a10 = m[4],
    a11 = m[5],
    a12 = m[6],
    a13 = m[7];
  const a20 = m[8],
    a21 = m[9],
    a22 = m[10],
    a23 = m[11];
  const a30 = m[12],
    a31 = m[13],
    a32 = m[14],
    a33 = m[15];
  const b00 = a00 * a11 - a01 * a10,
    b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10,
    b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11,
    b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30,
    b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30,
    b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31,
    b11 = a22 * a33 - a23 * a32;
  let det =
    b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return null;
  det = 1 / det;
  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return out;
}

/**
 * Normal matrix: the inverse transpose of the upper 3x3, so normals stay
 * perpendicular to surfaces that were scaled unevenly (the fish body is a
 * sphere scaled 0.8 x 1 x 1.5). Written into a 9-element column-major array.
 */
export function normalMatrix(
  m: Mat4,
  out: Float32Array = new Float32Array(9)
): Float32Array {
  const a = m[0],
    b = m[1],
    c = m[2];
  const d = m[4],
    e = m[5],
    f = m[6];
  const g = m[8],
    h = m[9],
    i = m[10];
  const A = e * i - f * h,
    B = -(d * i - f * g),
    C = d * h - e * g;
  let det = a * A + b * B + c * C;
  det = det ? 1 / det : 0;
  // inverse transpose = cofactor matrix / det
  out[0] = A * det;
  out[1] = B * det;
  out[2] = C * det;
  out[3] = -(b * i - c * h) * det;
  out[4] = (a * i - c * g) * det;
  out[5] = -(a * h - b * g) * det;
  out[6] = (b * f - c * e) * det;
  out[7] = -(a * f - c * d) * det;
  out[8] = (a * e - b * d) * det;
  return out;
}

/** Apply m to the point (x, y, z, 1) and divide by w. */
export function transformPoint(
  m: Mat4,
  x: number,
  y: number,
  z: number
): [number, number, number, number] {
  const X = m[0] * x + m[4] * y + m[8] * z + m[12];
  const Y = m[1] * x + m[5] * y + m[9] * z + m[13];
  const Z = m[2] * x + m[6] * y + m[10] * z + m[14];
  const W = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [X / W, Y / W, Z / W, W];
}

/**
 * The matrix stack itself. `current` is the model matrix that the next draw
 * call uses, exactly like GL_MODELVIEW without the camera.
 */
export class MatrixStack {
  current: Mat4 = identity();
  private stack: Mat4[] = [];
  private pool: Mat4[] = [];
  private tmp: Mat4 = new Float32Array(16);

  get depth(): number {
    return this.stack.length;
  }

  loadIdentity(): void {
    identity(this.current);
    this.pool.push(...this.stack);
    this.stack.length = 0;
  }

  push(): void {
    const copy = this.pool.pop() ?? new Float32Array(16);
    copy.set(this.current);
    this.stack.push(copy);
  }

  pop(): void {
    const top = this.stack.pop();
    if (!top) throw new Error("matrix stack underflow");
    this.pool.push(this.current);
    this.current = top;
  }

  translate(x: number, y: number, z: number): void {
    multiply(this.current, translation(x, y, z, this.tmp), this.current);
  }

  rotate(deg: number, x: number, y: number, z: number): void {
    multiply(this.current, rotation(deg, x, y, z, this.tmp), this.current);
  }

  scale(x: number, y: number, z: number): void {
    multiply(this.current, scaling(x, y, z, this.tmp), this.current);
  }
}

/** Wrap an angle in degrees into [-180, 180). */
export function wrapDeg(d: number): number {
  return ((((d + 180) % 360) + 360) % 360) - 180;
}
