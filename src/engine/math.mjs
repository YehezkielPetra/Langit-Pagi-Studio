// Pure WebGL2 3D Math Utilities (column-major Float32Array, RH NDC z in [-1, 1], [x, y, z, w] quaternions)

export function mat4Identity() {
  const out = new Float32Array(16);
  out[0] = 1;
  out[5] = 1;
  out[10] = 1;
  out[15] = 1;
  return out;
}

export function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4];
    const b1 = b[c * 4 + 1];
    const b2 = b[c * 4 + 2];
    const b3 = b[c * 4 + 3];
    out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function mat4Perspective(fovyRad, aspect, near, far) {
  const out = new Float32Array(16);
  const f = 1.0 / Math.tan(fovyRad * 0.5);
  const nf = 1.0 / (near - far);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4LookAt(eye, target, up) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let zLen = Math.hypot(zx, zy, zz);
  if (zLen > 1e-12) {
    zx /= zLen;
    zy /= zLen;
    zz /= zLen;
  } else {
    zx = 0;
    zy = 0;
    zz = 1;
  }

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  let xLen = Math.hypot(xx, xy, xz);
  if (xLen > 1e-12) {
    xx /= xLen;
    xy /= xLen;
    xz /= xLen;
  } else {
    // Fallback if up is parallel to view vector
    const altUp = Math.abs(zy) < 0.99 ? [0, 1, 0] : [0, 0, 1];
    xx = altUp[1] * zz - altUp[2] * zy;
    xy = altUp[2] * zx - altUp[0] * zz;
    xz = altUp[0] * zy - altUp[1] * zx;
    xLen = Math.hypot(xx, xy, xz) || 1;
    xx /= xLen;
    xy /= xLen;
    xz /= xLen;
  }

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  const out = new Float32Array(16);
  out[0] = xx;
  out[1] = yx;
  out[2] = zx;
  out[3] = 0;

  out[4] = xy;
  out[5] = yy;
  out[6] = zy;
  out[7] = 0;

  out[8] = xz;
  out[9] = yz;
  out[10] = zz;
  out[11] = 0;

  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

export function mat4FromTRS(t = [0, 0, 0], r = [0, 0, 0, 1], s = [1, 1, 1]) {
  let qx = r[0];
  let qy = r[1];
  let qz = r[2];
  let qw = r[3];
  const qLen = Math.hypot(qx, qy, qz, qw);
  if (qLen > 1e-12) {
    qx /= qLen;
    qy /= qLen;
    qz /= qLen;
    qw /= qLen;
  } else {
    qx = 0;
    qy = 0;
    qz = 0;
    qw = 1;
  }

  const x2 = qx + qx;
  const y2 = qy + qy;
  const z2 = qz + qz;
  const xx = qx * x2;
  const xy = qx * y2;
  const xz = qx * z2;
  const yy = qy * y2;
  const yz = qy * z2;
  const zz = qz * z2;
  const wx = qw * x2;
  const wy = qw * y2;
  const wz = qw * z2;

  const sx = s[0];
  const sy = s[1];
  const sz = s[2];

  const out = new Float32Array(16);
  out[0] = (1 - (yy + zz)) * sx;
  out[1] = (xy + wz) * sx;
  out[2] = (xz - wy) * sx;
  out[3] = 0;

  out[4] = (xy - wz) * sy;
  out[5] = (1 - (xx + zz)) * sy;
  out[6] = (yz + wx) * sy;
  out[7] = 0;

  out[8] = (xz + wy) * sz;
  out[9] = (yz - wx) * sz;
  out[10] = (1 - (xx + yy)) * sz;
  out[11] = 0;

  out[12] = t[0];
  out[13] = t[1];
  out[14] = t[2];
  out[15] = 1;
  return out;
}

export function mat4InvertTranspose3(m) {
  // Upper-left 3x3 columns: c0=(m[0],m[1],m[2]), c1=(m[4],m[5],m[6]), c2=(m[8],m[9],m[10])
  const a00 = m[0], a10 = m[1], a20 = m[2];
  const a01 = m[4], a11 = m[5], a21 = m[6];
  const a02 = m[8], a12 = m[9], a22 = m[10];

  // Cofactor columns: c1 x c2, c2 x c0, c0 x c1
  const c00 = a11 * a22 - a21 * a12;
  const c10 = a21 * a02 - a01 * a22;
  const c20 = a01 * a12 - a11 * a02;

  const c01 = a12 * a20 - a22 * a10;
  const c11 = a22 * a00 - a02 * a20;
  const c21 = a02 * a10 - a12 * a00;

  const c02 = a10 * a21 - a20 * a11;
  const c12 = a20 * a01 - a00 * a21;
  const c22 = a00 * a11 - a10 * a01;

  const det = a00 * c00 + a10 * c10 + a20 * c20;
  const out = new Float32Array(9);
  if (Math.abs(det) < 1e-12) {
    out[0] = 1;
    out[4] = 1;
    out[8] = 1;
    return out;
  }

  const invDet = 1.0 / det;
  out[0] = c00 * invDet;
  out[1] = c10 * invDet;
  out[2] = c20 * invDet;
  out[3] = c01 * invDet;
  out[4] = c11 * invDet;
  out[5] = c21 * invDet;
  out[6] = c02 * invDet;
  out[7] = c12 * invDet;
  out[8] = c22 * invDet;
  return out;
}

export function quatSlerp(a, b, t) {
  let ax = a[0], ay = a[1], az = a[2], aw = a[3];
  let bx = b[0], by = b[1], bz = b[2], bw = b[3];

  let cosHalfTheta = ax * bx + ay * by + az * bz + aw * bw;
  if (cosHalfTheta < 0) {
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
    cosHalfTheta = -cosHalfTheta;
  }

  let rx, ry, rz, rw;
  if (cosHalfTheta > 0.9995) {
    const s0 = 1 - t;
    rx = s0 * ax + t * bx;
    ry = s0 * ay + t * by;
    rz = s0 * az + t * bz;
    rw = s0 * aw + t * bw;
  } else {
    const clampedCos = Math.min(1, Math.max(-1, cosHalfTheta));
    const halfTheta = Math.acos(clampedCos);
    const sinHalfTheta = Math.sqrt(Math.max(0, 1 - clampedCos * clampedCos));
    if (sinHalfTheta < 1e-6) {
      rx = 0.5 * (ax + bx);
      ry = 0.5 * (ay + by);
      rz = 0.5 * (az + bz);
      rw = 0.5 * (aw + bw);
    } else {
      const ratioA = Math.sin((1 - t) * halfTheta) / sinHalfTheta;
      const ratioB = Math.sin(t * halfTheta) / sinHalfTheta;
      rx = ax * ratioA + bx * ratioB;
      ry = ay * ratioA + by * ratioB;
      rz = az * ratioA + bz * ratioB;
      rw = aw * ratioA + bw * ratioB;
    }
  }

  const out = new Float32Array(4);
  const len = Math.hypot(rx, ry, rz, rw) || 1;
  out[0] = rx / len;
  out[1] = ry / len;
  out[2] = rz / len;
  out[3] = rw / len;
  return out;
}

export function quatFromEuler(rx, ry, rz) {
  // Intrinsic YXZ order: qy * qx * qz
  const hx = rx * 0.5;
  const hy = ry * 0.5;
  const hz = rz * 0.5;
  const sx = Math.sin(hx), cx = Math.cos(hx);
  const sy = Math.sin(hy), cy = Math.cos(hy);
  const sz = Math.sin(hz), cz = Math.cos(hz);

  const out = new Float32Array(4);
  out[0] = cy * sx * cz + sy * cx * sz;
  out[1] = sy * cx * cz - cy * sx * sz;
  out[2] = cy * cx * sz - sy * sx * cz;
  out[3] = cy * cx * cz + sy * sx * sz;
  return out;
}

export function vec3Normalize(v) {
  const out = new Float32Array(3);
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len > 1e-12) {
    out[0] = v[0] / len;
    out[1] = v[1] / len;
    out[2] = v[2] / len;
  }
  return out;
}

export function vec3Lerp(a, b, t) {
  const out = new Float32Array(3);
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
  return out;
}
