// Fullscreen WebGL2 (#version 300 es) Atmospheric Anime Sky Pass for Kumo

const SKY_VERT_SRC = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aPosition;

out vec2 vNdc;

void main() {
  vNdc = aPosition;
  gl_Position = vec4(aPosition, 0.999999, 1.0);
}
`;

const SKY_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vNdc;

uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamForward;
uniform vec2 uTanHalfFov; // (tanHalfFovX, tanHalfFovY)
uniform float uTime;

out vec4 fragColor;

vec3 srgbToLinear(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

vec3 linearToSrgb(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
}

void main() {
  vec3 rayDir = normalize(
    uCamForward +
    uCamRight * (vNdc.x * uTanHalfFov.x) +
    uCamUp * (vNdc.y * uTanHalfFov.y)
  );

  // Kumo sRGB palette converted to linear space
  vec3 skyZenith  = srgbToLinear(vec3(0.169, 0.361, 0.541)); // #2B5C8A
  vec3 skyMid     = srgbToLinear(vec3(0.392, 0.596, 0.769)); // #6498C4
  vec3 skyHorizon = srgbToLinear(vec3(0.847, 0.784, 0.722)); // #D8C8B8
  vec3 sunWarm    = srgbToLinear(vec3(1.000, 0.760, 0.440)); // warm golden-hour glow
  vec3 groundHaze = srgbToLinear(vec3(0.720, 0.655, 0.610));

  float y = rayDir.y;
  float h = clamp(y, 0.0, 1.0);

  // Multi-stop anime sky gradient: tight warm horizon (dir.y < 0.06) rising quickly into vibrant azure & cerulean
  vec3 skyColor = mix(skyHorizon, skyMid, smoothstep(0.0, 0.085, h));
  skyColor = mix(skyColor, skyZenith, smoothstep(0.075, 0.34, h));

  // Below-horizon soft warm-slate atmospheric continuation
  if (y < 0.0) {
    skyColor = mix(skyHorizon, groundHaze, smoothstep(0.0, -0.35, y));
  }

  // Focused golden-hour sun halo matching Kumo's upper-left / mid-sky glow without washing out azure sky
  vec3 sunGlowDir = normalize(vec3(-0.34, 0.16, -0.92));
  float sunCos = max(dot(rayDir, sunGlowDir), 0.0);
  float wideHalo = pow(sunCos, 8.0) * 0.26;
  float midHalo = pow(sunCos, 28.0) * 0.36;
  float coreGlow = pow(sunCos, 120.0) * 0.48;

  // Tight golden horizon band concentrated at dir.y < 0.06
  float horizonBand = exp(-abs(y - 0.015) * 26.0);
  float azimuthBias = 0.45 + 0.55 * clamp(dot(normalize(vec3(rayDir.x, 0.0, rayDir.z)), normalize(vec3(-0.36, 0.0, -0.93))), 0.0, 1.0);
  skyColor += sunWarm * (wideHalo + midHalo + coreGlow);
  skyColor = mix(skyColor, sunWarm * 1.02, horizonBand * azimuthBias * 0.24);

  // Subtle anime atmospheric shimmer / upper-sky clarity
  float subtleDrift = 0.008 * sin(rayDir.x * 4.0 + uTime * 0.12) * smoothstep(0.05, 0.35, h);
  skyColor *= (1.0 + subtleDrift);

  // Gentle highlight compression to preserve cerulean richness
  vec3 mapped = skyColor / (vec3(1.0) + skyColor * 0.12);
  fragColor = vec4(linearToSrgb(mapped), 1.0);
}
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || "Unknown shader error";
    gl.deleteShader(shader);
    throw new Error(`Sky shader compile failed: ${info}`);
  }
  return shader;
}

function createProgram(gl, vertSrc, fragSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) || "Unknown link error";
    gl.deleteProgram(prog);
    throw new Error(`Sky program link failed: ${info}`);
  }
  return prog;
}

export class KumoSkyPass {
  constructor(gl) {
    this.gl = gl;
    this.program = createProgram(gl, SKY_VERT_SRC, SKY_FRAG_SRC);

    this.uCamRight = gl.getUniformLocation(this.program, "uCamRight");
    this.uCamUp = gl.getUniformLocation(this.program, "uCamUp");
    this.uCamForward = gl.getUniformLocation(this.program, "uCamForward");
    this.uTanHalfFov = gl.getUniformLocation(this.program, "uTanHalfFov");
    this.uTime = gl.getUniformLocation(this.program, "uTime");

    // Fullscreen triangle covering [-1, 1]^2
    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  render(viewMatrix, projMatrix, timeSeconds = 0) {
    const gl = this.gl;

    // Extract camera basis rows from column-major viewMatrix (forward is -row2)
    const rx = viewMatrix[0], ry = viewMatrix[4], rz = viewMatrix[8];
    const ux = viewMatrix[1], uy = viewMatrix[5], uz = viewMatrix[9];
    const fx = -viewMatrix[2], fy = -viewMatrix[6], fz = -viewMatrix[10];

    const tanHalfY = projMatrix[5] !== 0 ? 1.0 / projMatrix[5] : 0.41421356;
    const tanHalfX = projMatrix[0] !== 0 ? 1.0 / projMatrix[0] : tanHalfY;

    // Save state to restore cleanly
    const prevDepthTest = gl.isEnabled(gl.DEPTH_TEST);
    const prevCullFace = gl.isEnabled(gl.CULL_FACE);
    const prevBlend = gl.isEnabled(gl.BLEND);
    const prevDepthMask = gl.getParameter(gl.DEPTH_WRITEMASK);

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.depthMask(false);

    gl.useProgram(this.program);
    gl.uniform3f(this.uCamRight, rx, ry, rz);
    gl.uniform3f(this.uCamUp, ux, uy, uz);
    gl.uniform3f(this.uCamForward, fx, fy, fz);
    gl.uniform2f(this.uTanHalfFov, tanHalfX, tanHalfY);
    gl.uniform1f(this.uTime, timeSeconds);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.useProgram(null);

    // Restore GL state cleanly
    gl.depthMask(prevDepthMask);
    if (prevDepthTest) gl.enable(gl.DEPTH_TEST);
    else gl.disable(gl.DEPTH_TEST);
    if (prevCullFace) gl.enable(gl.CULL_FACE);
    else gl.disable(gl.CULL_FACE);
    if (prevBlend) gl.enable(gl.BLEND);
    else gl.disable(gl.BLEND);
  }

  dispose() {
    const gl = this.gl;
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.program) gl.deleteProgram(this.program);
    this.vbo = null;
    this.vao = null;
    this.program = null;
  }
}
