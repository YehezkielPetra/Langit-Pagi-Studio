import { mat4InvertTranspose3, mat4Multiply } from "./math.mjs";

const SHADER_TYPE_MAP = {
  toon: 0,
  building: 1,
  glass: 2,
  cloud: 3,
  foliage: 4,
  road: 5,
  character: 6,
  leaf: 7,
  miku: 8,
  miku_hair: 9,
  cloud_sprite: 10,
  miku_cloth: 11,
};

const CEL_VERT_SRC = `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aColor;
layout(location = 3) in vec2 aTexCoord;

uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProj;
uniform mat3 uNormalMatrix;
uniform float uTime;
uniform float uWindStrength;
uniform int uShaderType;

out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec4 vColor;
out vec2 vUv;

void main() {
  vec3 pos = aPosition;
  // Silky anime breeze flutter for Miku's hair (uShaderType == 9) & jacket/skirt cloth (uShaderType == 11)
  if (uWindStrength > 0.001) {
    if (uShaderType == 11) {
      // Jacket sleeves, blouson hem & skirt: pinned at collar/shoulders (y >= 1.28) and boots/legs (y <= 0.56)
      float topPin = clamp((1.30 - pos.y) / 0.36, 0.0, 1.0);
      float botPin = clamp((pos.y - 0.56) / 0.16, 0.0, 1.0);
      float outerMask = clamp((length(pos.xz) - 0.04) / 0.14, 0.25, 1.0);
      float clothFlex = topPin * topPin * botPin * outerMask;
      float cWave1 = sin(uTime * 2.4 + pos.y * 6.5 + pos.x * 7.5 - 0.4);
      float cWave2 = cos(uTime * 4.1 + pos.y * 10.0 - pos.z * 6.0);
      pos.x += (0.016 + 0.014 * cWave1 + 0.006 * cWave2) * clothFlex * uWindStrength;
      pos.z += (0.022 + 0.015 * cWave2 + 0.007 * cWave1) * clothFlex * uWindStrength;
      pos.y += (0.005 * sin(uTime * 3.0 + pos.x * 8.0)) * clothFlex * uWindStrength;
    } else {
      float hang = clamp((1.46 - pos.y) / 0.78, 0.0, 1.0);
      float flex = hang * hang;
      float wave1 = sin(uTime * 2.4 + pos.y * 5.2 + pos.x * 6.0);
      float wave2 = cos(uTime * 3.9 + pos.y * 8.5 - pos.z * 5.0);
      pos.x += (0.045 + 0.032 * wave1 + 0.012 * wave2) * flex * uWindStrength;
      pos.z += (0.055 + 0.026 * wave2) * flex * uWindStrength;
      pos.y += (0.012 * sin(uTime * 2.8 + pos.x * 7.0)) * flex * uWindStrength;
    }
  }
  vec4 worldPos = uModel * vec4(pos, 1.0);
  vWorldPos = worldPos.xyz;
  vec3 n = uNormalMatrix * aNormal;
  float nLen = length(n);
  vWorldNormal = nLen > 1e-6 ? n / nLen : vec3(0.0, 1.0, 0.0);
  vColor = aColor;
  vUv = aTexCoord;
  gl_Position = uProj * uView * worldPos;
}
`;

const CEL_FRAG_SRC = `#version 300 es
precision highp float;
precision highp int;

in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec4 vColor;
in vec2 vUv;

uniform vec3 uCameraPos;
uniform float uTime;
uniform int uShaderType;
uniform vec4 uBaseColorFactor;
uniform vec3 uEmissiveFactor;
uniform float uMetallic;
uniform float uRoughness;
uniform float uRimStrength;
uniform vec3 uShadowTint;
uniform int uDoubleSided;
uniform sampler2D uBaseColorTex;
uniform int uHasBaseColorTex;

out vec4 fragColor;

vec3 srgbToLinear(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

vec3 linearToSrgb(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 evalSkyScatter(vec3 dir) {
  vec3 skyZenith  = srgbToLinear(vec3(0.169, 0.361, 0.541));
  vec3 skyMid     = srgbToLinear(vec3(0.392, 0.596, 0.769));
  vec3 skyHorizon = srgbToLinear(vec3(0.847, 0.784, 0.722));
  vec3 sunWarm    = srgbToLinear(vec3(1.000, 0.760, 0.440));

  float h = clamp(dir.y, 0.0, 1.0);
  vec3 col = mix(skyHorizon, skyMid, smoothstep(0.0, 0.085, h));
  col = mix(col, skyZenith, smoothstep(0.075, 0.34, h));

  vec3 sunGlowDir = normalize(vec3(-0.34, 0.16, -0.92));
  float sunCos = max(dot(dir, sunGlowDir), 0.0);
  col += sunWarm * (pow(sunCos, 8.0) * 0.26 + pow(sunCos, 28.0) * 0.34);
  return col;
}

void main() {
  vec3 N = normalize(vWorldNormal);
  if (uDoubleSided == 1 && !gl_FrontFacing) {
    N = -N;
  }

  vec3 viewVec = uCameraPos - vWorldPos;
  float dist = length(viewVec);
  vec3 V = dist > 1e-6 ? viewVec / dist : vec3(0.0, 0.0, 1.0);
  vec3 L = normalize(vec3(-0.58, 0.52, 0.62));

  vec3 sunColor   = srgbToLinear(vec3(1.000, 0.706, 0.341)); // #FFB457
  vec3 skyAmbient = srgbToLinear(vec3(0.424, 0.553, 0.722)); // #6C8DB8
  vec3 groundFill = srgbToLinear(vec3(0.440, 0.325, 0.265));
  vec3 warmWindow = srgbToLinear(vec3(0.965, 0.757, 0.455)); // #F6C174
  vec3 goldGlass  = srgbToLinear(vec3(0.914, 0.608, 0.306)); // #E99B4E

  vec3 albedo = uBaseColorFactor.rgb * vColor.rgb;
  float alpha = clamp(uBaseColorFactor.a * vColor.a, 0.0, 1.0);
  if (uHasBaseColorTex == 1) {
    vec4 texel = texture(uBaseColorTex, vUv);
    if (uShaderType == 10) {
      alpha *= texel.a;
      if (alpha < 0.005) discard;
      // Un-premultiply cloud sprite so feathery edges stay luminous morning white (zero smoky halo)
      vec3 unpremul = texel.rgb / max(texel.a, 0.005);
      albedo *= srgbToLinear(clamp(unpremul, 0.0, 1.0));
    } else {
      albedo *= srgbToLinear(texel.rgb);
      alpha *= texel.a;
      if (alpha < 0.08) discard;
    }
  }
  vec3 emissive = uEmissiveFactor;

  float ndl = dot(N, L);
  float ndv = clamp(dot(N, V), 0.0, 1.0);

  // Soft-stepped anime cel shading ramp
  float celStep1 = smoothstep(-0.08, 0.10, ndl);
  float celStep2 = smoothstep(0.32, 0.54, ndl);
  float hemi = N.y * 0.5 + 0.5;
  vec3 ambientCol = mix(groundFill, skyAmbient, hemi) * 0.68;
  vec3 shadowCol = albedo * ambientCol * mix(vec3(1.0), uShadowTint, 0.65);
  vec3 litCol = albedo * (sunColor * mix(0.84, 1.18, celStep2) + ambientCol * 0.42);

  vec3 shaded = mix(shadowCol, litCol, celStep1);

  // Shader-type specializations
  if (uShaderType == 1) {
    // "building": classic masonry recessed bay frame + subtle stone mortar/sunlight variation
    // Physical glassMesh & litGlassMesh quads handle window reflections & amber glow cleanly
    float isWall = 1.0 - smoothstep(0.35, 0.65, abs(N.y));
    float uvScaleCheck = step(0.15, max(fwidth(vUv.x), 0.0) + max(abs(vUv.x), abs(vUv.y)));
    if (isWall > 0.05 && uvScaleCheck > 0.5) {
      vec2 cell = floor(vUv);
      vec2 f = fract(vUv);
      vec2 fw = max(fwidth(vUv), vec2(0.004));

      // Recessed masonry window-bay reveal & pilaster bevel shading
      float wx = smoothstep(0.15 - fw.x, 0.15 + fw.x, f.x) * (1.0 - smoothstep(0.85 - fw.x, 0.85 + fw.x, f.x));
      float wy = smoothstep(0.14 - fw.y, 0.14 + fw.y, f.y) * (1.0 - smoothstep(0.86 - fw.y, 0.86 + fw.y, f.y));
      float bayRecess = wx * wy * isWall;

      // Stone horizontal mortar courses & story cornice accent
      float coursePhase = fract(vUv.y * 4.0);
      float mortar = (1.0 - smoothstep(0.0, 0.06 + fw.y * 4.0, coursePhase)) * (1.0 - bayRecess);
      float sill = smoothstep(0.10, 0.14, f.y) * (1.0 - smoothstep(0.14, 0.18, f.y)) *
                   smoothstep(0.12, 0.15, f.x) * (1.0 - smoothstep(0.85, 0.88, f.x));
      float lintel = smoothstep(0.84, 0.88, f.y) * (1.0 - smoothstep(0.88, 0.92, f.y)) *
                     smoothstep(0.12, 0.15, f.x) * (1.0 - smoothstep(0.85, 0.88, f.x));

      float stoneTone = 0.96 + 0.06 * sin(cell.x * 2.1 + cell.y * 3.7);
      shaded *= stoneTone;
      shaded *= (1.0 - mortar * 0.10 * isWall);
      shaded *= (1.0 - bayRecess * 0.16);
      shaded *= (1.0 - sill * 0.20 * isWall);
      shaded += albedo * lintel * (0.14 * celStep1) * isWall;
    }
  } else if (uShaderType == 2) {
    // "glass": modern curtain-wall glass facade with golden sunset & sky reflections
    vec2 cell = floor(vUv);
    vec2 f = fract(vUv);
    vec2 fw = max(fwidth(vUv), vec2(0.004));

    float mx = 1.0 - smoothstep(0.05, 0.05 + fw.x, min(f.x, 1.0 - f.x));
    float my = 1.0 - smoothstep(0.06, 0.06 + fw.y, min(f.y, 1.0 - f.y));
    float mullion = clamp(max(mx, my), 0.0, 1.0);

    vec3 R = reflect(-V, N);
    vec3 skyRefl = evalSkyScatter(R);
    float paneVar = hash21(cell + floor(vWorldPos.xz * 0.13));
    float sunRefl = pow(max(dot(R, L), 0.0), 4.0) + smoothstep(0.15, 0.75, ndl) * 0.35;
    float fresnel = mix(0.35, 0.92, pow(1.0 - ndv, 2.4));

    vec3 glassTint = mix(albedo * 0.75, skyRefl, fresnel);
    glassTint = mix(glassTint, goldGlass * 1.15, clamp(sunRefl * 0.65, 0.0, 0.80));
    glassTint *= (0.86 + 0.22 * paneVar);

    // Subtle warm interior tint only on un-emissive glass curtain-wall bays
    float hasExplicitEmissive = step(0.05, length(uEmissiveFactor));
    float warmFloor = step(0.84, paneVar) * 0.34 * (1.0 - hasExplicitEmissive);
    glassTint = mix(glassTint, warmWindow, warmFloor);
    emissive += warmWindow * warmFloor * 0.25 * (1.0 - mullion);

    vec3 mullionCol = srgbToLinear(vec3(0.18, 0.22, 0.28)) * (0.45 + 0.55 * celStep1);
    shaded = mix(glassTint, mullionCol, mullion * 0.88);
  } else if (uShaderType == 3) {
    // "cloud": sunlit cream tops, soft lavender-peach midtones, cool slate undersides
    vec3 cloudTop   = srgbToLinear(vec3(0.980, 0.965, 0.941)); // #FAF6F0
    vec3 cloudMid   = srgbToLinear(vec3(0.796, 0.745, 0.788)); // #CBBEC9
    vec3 cloudUnder = srgbToLinear(vec3(0.451, 0.514, 0.631)); // #7383A1

    float puff = 0.5 + 0.5 * sin(vWorldPos.x * 0.22 + vWorldPos.z * 0.16) * cos(vWorldPos.y * 0.35);
    float lightHeight = clamp(ndl * 0.55 + N.y * 0.45 + 0.22 + (puff - 0.5) * 0.12, 0.0, 1.0);
    vec3 baseCloud = mix(cloudUnder, cloudMid, smoothstep(0.12, 0.52, lightHeight));
    baseCloud = mix(baseCloud, cloudTop, smoothstep(0.48, 0.84, lightHeight));
    shaded = baseCloud * mix(vec3(1.0), albedo * 1.15, 0.45);
    // Warm golden rim on cloud edges facing the sun
    float cloudRim = pow(1.0 - ndv, 2.2) * smoothstep(-0.1, 0.6, ndl);
    shaded += sunColor * cloudRim * 0.22;
  } else if (uShaderType == 4) {
    // "foliage": vibrant backlit autumn canopies with painterly dapple
    float dapple = 0.86 + 0.24 * sin(vWorldPos.x * 3.7 + vWorldPos.y * 4.3) * cos(vWorldPos.z * 3.9 - vWorldPos.y * 2.1);
    float backLit = pow(max(dot(V, -L), 0.0), 2.2) * 0.45;
    float leafCel = smoothstep(-0.22, 0.25, ndl + (dapple - 0.86) * 0.6);
    vec3 autumnShadow = albedo * mix(skyAmbient * 0.65, srgbToLinear(vec3(0.58, 0.24, 0.16)), 0.72);
    vec3 autumnLit = albedo * sunColor * 1.25 * dapple + srgbToLinear(vec3(0.96, 0.66, 0.15)) * backLit * 0.55;
    shaded = mix(autumnShadow, autumnLit, leafCel);
  } else if (uShaderType == 5) {
    // "road": dark cool slate asphalt + diagonal golden-hour light shafts + road markings
    float lum = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
    if (N.y > 0.7 && lum < 0.22) {
      float fwU = max(fwidth(vUv.x), 0.0015);
      float fwV = max(fwidth(vUv.y), 0.02);

      // Subtle asphalt texture & tire track sheen
      float grain = 0.96 + 0.08 * hash21(floor(vUv * vec2(120.0, 220.0)));
      float laneWear = 1.0 - 0.08 * (exp(-pow((vUv.x - 0.25) * 14.0, 2.0)) + exp(-pow((vUv.x - 0.75) * 14.0, 2.0)));
      shaded *= grain * laneWear;

      // Diagonal golden-hour sunlight/shadow shafts slicing across the boulevard
      float diagCoord = vWorldPos.z * 0.30 + vWorldPos.x * 0.72;
      float sunShaft = smoothstep(-0.20, 0.32, sin(diagCoord));
      float curbLight = smoothstep(0.10, 0.88, vUv.x);
      float roadLightMask = clamp(mix(sunShaft * 0.55, 0.40 + 0.60 * sunShaft, curbLight), 0.0, 1.0);
      vec3 roadShadow = shaded * vec3(0.76, 0.82, 0.96);
      vec3 roadSunlit = shaded * vec3(1.26, 1.08, 0.84) + sunColor * albedo * 0.36;
      shaded = mix(roadShadow, roadSunlit, roadLightMask);

      // Double yellow center line around u = 0.5
      float dCenter = abs(vUv.x - 0.5);
      float yellowL = smoothstep(0.008 - fwU, 0.008 + fwU, dCenter) * (1.0 - smoothstep(0.020 - fwU, 0.020 + fwU, dCenter));
      vec3 yellowCol = srgbToLinear(vec3(0.851, 0.643, 0.231)); // #D9A43B

      // Dashed white lane lines at u = 0.25 and u = 0.75
      float dLane = min(abs(vUv.x - 0.25), abs(vUv.x - 0.75));
      float laneWidthMask = 1.0 - smoothstep(0.009 - fwU, 0.009 + fwU, dLane);
      float dashPhase = fract(vUv.y * 0.16); // ~6.25m repeat
      float dashMask = smoothstep(0.05 - fwV * 0.16, 0.05 + fwV * 0.16, dashPhase) *
                       (1.0 - smoothstep(0.45 - fwV * 0.16, 0.45 + fwV * 0.16, dashPhase));
      float whiteStripe = laneWidthMask * dashMask;
      vec3 whiteCol = srgbToLinear(vec3(0.84, 0.83, 0.80));

      vec3 stripeLight = mix(ambientCol * 0.82, sunColor * 1.08, mix(0.35, 1.0, roadLightMask) * celStep1);
      vec3 yellowLit = yellowCol * stripeLight;
      vec3 whiteLit  = whiteCol  * stripeLight;
      shaded = mix(shaded, yellowLit, yellowL * 0.92);
      shaded = mix(shaded, whiteLit, whiteStripe * 0.88);
    }
  } else if (uShaderType == 6) {
    // "character": crisp anime cel-shading + hair sheen + warm rim
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 22.0) * smoothstep(0.1, 0.4, ndl);
    float hairBand = smoothstep(0.45, 0.70, spec) * (1.0 - uRoughness * 0.4);
    shaded += sunColor * hairBand * 0.18;
  } else if (uShaderType == 7) {
    // "leaf": warm glowing autumn drifting leaves
    float twoSideLit = smoothstep(-0.25, 0.45, abs(ndl));
    shaded = mix(albedo * srgbToLinear(vec3(0.75, 0.35, 0.22)), albedo * sunColor * 1.35, twoSideLit);
    emissive += albedo * 0.22;
  } else if (uShaderType == 8 || uShaderType == 9 || uShaderType == 11) {
    // "miku", "miku_hair" & "miku_cloth": crisp daylight blue-sky anime cel-shading preserving original Miku textures
    vec3 skyKey = srgbToLinear(vec3(1.00, 0.97, 0.94));
    vec3 skyFill = srgbToLinear(vec3(0.68, 0.80, 0.96));
    float softCel = smoothstep(-0.25, 0.30, ndl);
    vec3 mikuShadow = albedo * mix(vec3(0.76), skyFill * 0.88, 0.55);
    vec3 mikuLit = albedo * mix(skyFill * 0.95, skyKey * 1.08, 0.72);
    shaded = mix(mikuShadow, mikuLit, softCel);
    if (uShaderType == 9) {
      // Subtle glossy anime hair sheen
      vec3 H = normalize(L + V);
      float hairSpec = pow(max(dot(N, H), 0.0), 18.0) * smoothstep(0.0, 0.5, ndl);
      shaded += srgbToLinear(vec3(0.85, 0.98, 1.0)) * hairSpec * 0.22;
    }
  } else if (uShaderType == 10) {
    // "cloud_sprite": natural sunlit volumetric clouds from uploaded EPS sprites
    vec3 warmTop = srgbToLinear(vec3(1.00, 0.985, 0.96));
    vec3 coolBase = srgbToLinear(vec3(0.82, 0.87, 0.94));
    float grad = clamp(vUv.y * 0.65 + 0.35, 0.0, 1.0);
    shaded = albedo * mix(coolBase, warmTop, grad);
  }

  // Warm Fresnel rim highlight (subtle on road/clouds, strong on character & hero elements)
  float rimPower = uShaderType == 6 ? 2.6 : 3.2;
  float rimMask = smoothstep(-0.20, 0.48, ndl);
  float rim = pow(1.0 - ndv, rimPower) * rimMask * uRimStrength;
  vec3 finalColor = shaded + emissive + sunColor * rim * 0.75;

  // Atmospheric exp2 horizon fog matching sky scatter
  float heightFade = exp(-max(vWorldPos.y, 0.0) * 0.032);
  float fogDensity = 0.0110 * (0.42 + 0.58 * heightFade);
  float fogArg = fogDensity * dist;
  float fogFactor = clamp(1.0 - exp2(-fogArg * fogArg * 1.442695), 0.0, 1.0);
  if (uShaderType == 3 || uShaderType == 10) {
    fogFactor *= 0.16;
  } else if (uShaderType == 8 || uShaderType == 9 || uShaderType == 11) {
    fogFactor *= 0.12;
  }
  vec3 fogColor = evalSkyScatter(normalize(vWorldPos - uCameraPos));
  finalColor = mix(finalColor, fogColor, fogFactor);

  // Gentle highlight compression + sRGB output
  vec3 mapped = finalColor / (vec3(1.0) + finalColor * 0.12);
  fragColor = vec4(linearToSrgb(mapped), alpha);
}
`;

const OUTLINE_VERT_SRC = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;

uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProj;
uniform mat3 uNormalMatrix;
uniform vec2 uViewportSize;
uniform float uOutlineWidth;

void main() {
  vec4 worldPos = uModel * vec4(aPosition, 1.0);
  vec4 clipPos = uProj * uView * worldPos;

  vec3 wn = uNormalMatrix * aNormal;
  float wnLen = length(wn);
  wn = wnLen > 1e-6 ? wn / wnLen : vec3(0.0, 1.0, 0.0);

  vec2 clipNormal = (uProj * uView * vec4(wn, 0.0)).xy;
  float cnLen = length(clipNormal);
  if (cnLen > 1e-5) {
    clipNormal /= cnLen;
    // Slight distance taper so foreground girl & hero trees get crisp ink without distant clutter
    float distScale = clamp(14.0 / max(clipPos.w, 1.0), 0.45, 1.35);
    vec2 offsetNdc = clipNormal * (uOutlineWidth * distScale * 2.0 / max(uViewportSize, vec2(1.0)));
    clipPos.xy += offsetNdc * clipPos.w;
  }

  gl_Position = clipPos;
}
`;

const OUTLINE_FRAG_SRC = `#version 300 es
precision highp float;

out vec4 fragColor;

void main() {
  // Deep warm-charcoal ink #241C22
  fragColor = vec4(0.141, 0.110, 0.133, 1.0);
}
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || "Unknown shader error";
    gl.deleteShader(shader);
    throw new Error(`Renderer shader compile failed: ${info}`);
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
    throw new Error(`Renderer program link failed: ${info}`);
  }
  return prog;
}

function computeBoundingCenter(positions) {
  if (!positions || positions.length < 3) return [0, 0, 0];
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  return [
    0.5 * (minX + maxX),
    0.5 * (minY + maxY),
    0.5 * (minZ + maxZ),
  ];
}

function extractCameraPosFromView(viewMatrix) {
  const tx = viewMatrix[12], ty = viewMatrix[13], tz = viewMatrix[14];
  return [
    -(viewMatrix[0] * tx + viewMatrix[1] * ty + viewMatrix[2] * tz),
    -(viewMatrix[4] * tx + viewMatrix[5] * ty + viewMatrix[6] * tz),
    -(viewMatrix[8] * tx + viewMatrix[9] * ty + viewMatrix[10] * tz),
  ];
}

export class KumoRenderer {
  constructor(gl) {
    this.gl = gl;
    this.uploadedAssets = new Map();
    this.uploadedTextures = new Map();

    // 1x1 white fallback texture so sampler2D is always bound cleanly
    this.fallbackTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.fallbackTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.bindTexture(gl.TEXTURE_2D, null);

    // Main cel-shaded program
    this.celProgram = createProgram(gl, CEL_VERT_SRC, CEL_FRAG_SRC);
    this.celLocs = {
      uModel: gl.getUniformLocation(this.celProgram, "uModel"),
      uView: gl.getUniformLocation(this.celProgram, "uView"),
      uProj: gl.getUniformLocation(this.celProgram, "uProj"),
      uNormalMatrix: gl.getUniformLocation(this.celProgram, "uNormalMatrix"),
      uCameraPos: gl.getUniformLocation(this.celProgram, "uCameraPos"),
      uTime: gl.getUniformLocation(this.celProgram, "uTime"),
      uWindStrength: gl.getUniformLocation(this.celProgram, "uWindStrength"),
      uShaderType: gl.getUniformLocation(this.celProgram, "uShaderType"),
      uBaseColorFactor: gl.getUniformLocation(this.celProgram, "uBaseColorFactor"),
      uEmissiveFactor: gl.getUniformLocation(this.celProgram, "uEmissiveFactor"),
      uMetallic: gl.getUniformLocation(this.celProgram, "uMetallic"),
      uRoughness: gl.getUniformLocation(this.celProgram, "uRoughness"),
      uRimStrength: gl.getUniformLocation(this.celProgram, "uRimStrength"),
      uShadowTint: gl.getUniformLocation(this.celProgram, "uShadowTint"),
      uDoubleSided: gl.getUniformLocation(this.celProgram, "uDoubleSided"),
      uBaseColorTex: gl.getUniformLocation(this.celProgram, "uBaseColorTex"),
      uHasBaseColorTex: gl.getUniformLocation(this.celProgram, "uHasBaseColorTex"),
    };

    // Pass 2 outline program
    this.outlineProgram = createProgram(gl, OUTLINE_VERT_SRC, OUTLINE_FRAG_SRC);
    this.outlineLocs = {
      uModel: gl.getUniformLocation(this.outlineProgram, "uModel"),
      uView: gl.getUniformLocation(this.outlineProgram, "uView"),
      uProj: gl.getUniformLocation(this.outlineProgram, "uProj"),
      uNormalMatrix: gl.getUniformLocation(this.outlineProgram, "uNormalMatrix"),
      uViewportSize: gl.getUniformLocation(this.outlineProgram, "uViewportSize"),
      uOutlineWidth: gl.getUniformLocation(this.outlineProgram, "uOutlineWidth"),
    };
  }

  uploadAsset(asset) {
    if (this.uploadedAssets.has(asset)) {
      return this.uploadedAssets.get(asset);
    }

    const gl = this.gl;
    const gpuMeshes = [];

    for (const mesh of asset.meshes || []) {
      const gpuPrimitives = [];
      for (const prim of mesh.primitives || []) {
        const attrs = prim.attributes || {};
        const pos = attrs.POSITION;
        const vertexCount = prim.vertexCount || (pos ? (pos.length / 3) | 0 : 0);
        if (!pos || vertexCount === 0) {
          gpuPrimitives.push(null);
          continue;
        }

        const norm = attrs.NORMAL || new Float32Array(vertexCount * 3);
        if (!attrs.NORMAL) {
          for (let i = 1; i < norm.length; i += 3) norm[i] = 1;
        }

        let color;
        if (!attrs.COLOR_0) {
          color = new Float32Array(vertexCount * 4);
          color.fill(1);
        } else if (attrs.COLOR_0 instanceof Float32Array && attrs.COLOR_0.length === vertexCount * 4) {
          color = attrs.COLOR_0;
        } else {
          // Normalize integer COLOR_0 (e.g. Blender UNSIGNED_SHORT/UNSIGNED_BYTE) and expand VEC3 -> VEC4
          const rawCol = attrs.COLOR_0;
          const compCount = rawCol.length >= vertexCount * 4 ? 4 : 3;
          const invScale =
            rawCol instanceof Uint16Array
              ? 1 / 65535
              : rawCol instanceof Uint8Array
                ? 1 / 255
                : 1;
          color = new Float32Array(vertexCount * 4);
          for (let vi = 0; vi < vertexCount; vi++) {
            const srcBase = vi * compCount;
            const dstBase = vi * 4;
            color[dstBase] = rawCol[srcBase] * invScale;
            color[dstBase + 1] = rawCol[srcBase + 1] * invScale;
            color[dstBase + 2] = rawCol[srcBase + 2] * invScale;
            color[dstBase + 3] = compCount === 4 ? rawCol[srcBase + 3] * invScale : 1.0;
          }
        }

        const uv = attrs.TEXCOORD_0 || new Float32Array(vertexCount * 2);

        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);

        const vbos = [];
        const bindAttrib = (loc, data, size) => {
          const buf = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
          vbos.push(buf);
        };

        bindAttrib(0, pos, 3);
        bindAttrib(1, norm, 3);
        bindAttrib(2, color, 4);
        bindAttrib(3, uv, 2);

        let ibo = null;
        let indexCount = 0;
        let indexType = 0;
        if (prim.indices && prim.indices.length > 0) {
          ibo = gl.createBuffer();
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, prim.indices, gl.STATIC_DRAW);
          indexCount = prim.indices.length;
          indexType =
            prim.indices instanceof Uint32Array
              ? gl.UNSIGNED_INT
              : gl.UNSIGNED_SHORT;
        }

        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);

        gpuPrimitives.push({
          vao,
          vbos,
          ibo,
          indexCount,
          indexType,
          vertexCount,
          mode: prim.mode ?? gl.TRIANGLES,
          materialIndex: prim.material ?? 0,
          center: computeBoundingCenter(pos),
        });
      }
      gpuMeshes.push(gpuPrimitives);
    }

    this.uploadedAssets.set(asset, gpuMeshes);

    // Upload any embedded glTF images as WebGL2 textures
    const gpuTexList = [];
    for (const img of asset.images || []) {
      if (img && img.bitmap) {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img.bitmap);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gpuTexList.push(tex);
      } else {
        gpuTexList.push(null);
      }
    }
    this.uploadedTextures.set(asset, gpuTexList);

    return gpuMeshes;
  }

  render(sceneEntries, viewMatrix, projMatrix, cameraPos = null, timeSeconds = 0) {
    const gl = this.gl;
    const entries = Array.isArray(sceneEntries) ? sceneEntries : [sceneEntries];
    const camPos = cameraPos || extractCameraPosFromView(viewMatrix);

    const opaqueDraws = [];
    const outlineDraws = [];
    const blendDraws = [];

    for (const entry of entries) {
      if (!entry) continue;
      const asset = entry.asset || entry;
      const rootMatrix = entry.rootMatrix || asset.rootMatrix || null;
      const gpuMeshes = this.uploadAsset(asset);
      const materials = asset.materials || [];
      const nodes = asset.nodes || [];

      for (let n = 0; n < nodes.length; n++) {
        const node = nodes[n];
        if (node.mesh === undefined || node.mesh === null) continue;
        const gpuPrims = gpuMeshes[node.mesh];
        if (!gpuPrims) continue;

        const modelMatrix = rootMatrix
          ? mat4Multiply(rootMatrix, node.worldMatrix)
          : node.worldMatrix;
        const normalMatrix = mat4InvertTranspose3(modelMatrix);

        for (let p = 0; p < gpuPrims.length; p++) {
          const gpuPrim = gpuPrims[p];
          if (!gpuPrim) continue;

          const mat = materials[gpuPrim.materialIndex] || {
            pbrMetallicRoughness: {
              baseColorFactor: [1, 1, 1, 1],
              metallicFactor: 0,
              roughnessFactor: 1,
            },
            emissiveFactor: [0, 0, 0],
            alphaMode: "OPAQUE",
            doubleSided: false,
            extras: {},
          };

          const item = { gpuPrim, mat, asset, modelMatrix, normalMatrix };

          if (mat.alphaMode === "BLEND") {
            const c = gpuPrim.center;
            const wx =
              modelMatrix[0] * c[0] +
              modelMatrix[4] * c[1] +
              modelMatrix[8] * c[2] +
              modelMatrix[12];
            const wy =
              modelMatrix[1] * c[0] +
              modelMatrix[5] * c[1] +
              modelMatrix[9] * c[2] +
              modelMatrix[13];
            const wz =
              modelMatrix[2] * c[0] +
              modelMatrix[6] * c[1] +
              modelMatrix[10] * c[2] +
              modelMatrix[14];
            item.viewZ =
              viewMatrix[2] * wx +
              viewMatrix[6] * wy +
              viewMatrix[10] * wz +
              viewMatrix[14];
            blendDraws.push(item);
          } else {
            opaqueDraws.push(item);
            if (!mat.doubleSided && mat.extras?.kumo?.outline === true) {
              outlineDraws.push(item);
            }
          }
        }
      }
    }

    const drawItemGeometry = (gpuPrim) => {
      gl.bindVertexArray(gpuPrim.vao);
      if (gpuPrim.ibo) {
        gl.drawElements(
          gpuPrim.mode,
          gpuPrim.indexCount,
          gpuPrim.indexType,
          0
        );
      } else {
        gl.drawArrays(gpuPrim.mode, 0, gpuPrim.vertexCount);
      }
    };

    const bindMaterialUniforms = (mat, asset) => {
      const pbr = mat.pbrMetallicRoughness || {};
      const baseColor = pbr.baseColorFactor || [1, 1, 1, 1];
      const emissive = mat.emissiveFactor || [0, 0, 0];
      const kumo = mat.extras?.kumo || {};
      const shaderType = SHADER_TYPE_MAP[kumo.shaderType] ?? 0;
      const rimStrength = kumo.rimStrength ?? 0.35;
      const shadowTint = kumo.shadowTint || [0.75, 0.78, 0.92];
      const windStrength = kumo.windStrength ?? 0.0;

      const texList = asset ? this.uploadedTextures.get(asset) : null;
      const texObj =
        texList && mat.baseColorImageIndex !== null && mat.baseColorImageIndex !== undefined
          ? texList[mat.baseColorImageIndex]
          : null;

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texObj || this.fallbackTex);
      gl.uniform1i(this.celLocs.uBaseColorTex, 0);
      gl.uniform1i(this.celLocs.uHasBaseColorTex, texObj ? 1 : 0);
      gl.uniform1f(this.celLocs.uWindStrength, windStrength);

      gl.uniform1i(this.celLocs.uShaderType, shaderType);
      gl.uniform4f(
        this.celLocs.uBaseColorFactor,
        baseColor[0],
        baseColor[1],
        baseColor[2],
        baseColor[3]
      );
      gl.uniform3f(
        this.celLocs.uEmissiveFactor,
        emissive[0],
        emissive[1],
        emissive[2]
      );
      gl.uniform1f(this.celLocs.uMetallic, pbr.metallicFactor ?? 0);
      gl.uniform1f(this.celLocs.uRoughness, pbr.roughnessFactor ?? 1);
      gl.uniform1f(this.celLocs.uRimStrength, rimStrength);
      gl.uniform3f(
        this.celLocs.uShadowTint,
        shadowTint[0],
        shadowTint[1],
        shadowTint[2]
      );
      gl.uniform1i(this.celLocs.uDoubleSided, mat.doubleSided ? 1 : 0);
    };

    // =========================================================================
    // Pass 1: Opaque (alphaMode !== "BLEND")
    // =========================================================================
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.cullFace(gl.BACK);

    gl.useProgram(this.celProgram);
    gl.uniformMatrix4fv(this.celLocs.uView, false, viewMatrix);
    gl.uniformMatrix4fv(this.celLocs.uProj, false, projMatrix);
    gl.uniform3f(this.celLocs.uCameraPos, camPos[0], camPos[1], camPos[2]);
    gl.uniform1f(this.celLocs.uTime, timeSeconds);

    for (let i = 0; i < opaqueDraws.length; i++) {
      const { gpuPrim, mat, asset, modelMatrix, normalMatrix } = opaqueDraws[i];
      if (mat.doubleSided) {
        gl.disable(gl.CULL_FACE);
      } else {
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
      }
      gl.uniformMatrix4fv(this.celLocs.uModel, false, modelMatrix);
      gl.uniformMatrix3fv(this.celLocs.uNormalMatrix, false, normalMatrix);
      bindMaterialUniforms(mat, asset);
      drawItemGeometry(gpuPrim);
    }

    // =========================================================================
    // Pass 2: Anime Outline (!doubleSided && alphaMode !== "BLEND" && outline === true)
    // =========================================================================
    if (outlineDraws.length > 0) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.FRONT);

      gl.useProgram(this.outlineProgram);
      gl.uniformMatrix4fv(this.outlineLocs.uView, false, viewMatrix);
      gl.uniformMatrix4fv(this.outlineLocs.uProj, false, projMatrix);
      gl.uniform2f(
        this.outlineLocs.uViewportSize,
        gl.drawingBufferWidth || 1280,
        gl.drawingBufferHeight || 720
      );

      for (let i = 0; i < outlineDraws.length; i++) {
        const { gpuPrim, mat, modelMatrix, normalMatrix } = outlineDraws[i];
        const shaderType = mat.extras?.kumo?.shaderType;
        const width = shaderType === "character" ? 1.75 : 1.35;
        gl.uniform1f(this.outlineLocs.uOutlineWidth, width);
        gl.uniformMatrix4fv(this.outlineLocs.uModel, false, modelMatrix);
        gl.uniformMatrix3fv(this.outlineLocs.uNormalMatrix, false, normalMatrix);
        drawItemGeometry(gpuPrim);
      }

      // Immediately restore BACK face culling after Pass 2
      gl.cullFace(gl.BACK);
    }

    // =========================================================================
    // Pass 3: Translucent (alphaMode === "BLEND"), back-to-front sorted by view-space Z
    // =========================================================================
    if (blendDraws.length > 0) {
      blendDraws.sort((a, b) => a.viewZ - b.viewZ);

      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      gl.useProgram(this.celProgram);
      gl.uniformMatrix4fv(this.celLocs.uView, false, viewMatrix);
      gl.uniformMatrix4fv(this.celLocs.uProj, false, projMatrix);
      gl.uniform3f(this.celLocs.uCameraPos, camPos[0], camPos[1], camPos[2]);
      gl.uniform1f(this.celLocs.uTime, timeSeconds);

      for (let i = 0; i < blendDraws.length; i++) {
        const { gpuPrim, mat, asset, modelMatrix, normalMatrix } = blendDraws[i];
        if (mat.doubleSided) {
          gl.disable(gl.CULL_FACE);
        } else {
          gl.enable(gl.CULL_FACE);
          gl.cullFace(gl.BACK);
        }
        gl.uniformMatrix4fv(this.celLocs.uModel, false, modelMatrix);
        gl.uniformMatrix3fv(this.celLocs.uNormalMatrix, false, normalMatrix);
        bindMaterialUniforms(mat, asset);
        drawItemGeometry(gpuPrim);
      }
    }

    // Restore clean default state
    gl.bindVertexArray(null);
    gl.useProgram(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
  }

  dispose() {
    const gl = this.gl;
    for (const gpuMeshes of this.uploadedAssets.values()) {
      for (const prims of gpuMeshes) {
        for (const p of prims) {
          if (!p) continue;
          if (p.vao) gl.deleteVertexArray(p.vao);
          for (const b of p.vbos) gl.deleteBuffer(b);
          if (p.ibo) gl.deleteBuffer(p.ibo);
        }
      }
    }
    this.uploadedAssets.clear();
    if (this.celProgram) gl.deleteProgram(this.celProgram);
    if (this.outlineProgram) gl.deleteProgram(this.outlineProgram);
    this.celProgram = null;
    this.outlineProgram = null;
  }
}
