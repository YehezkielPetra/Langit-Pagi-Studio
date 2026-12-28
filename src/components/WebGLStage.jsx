import { useEffect, useRef } from "react";
import { mat4FromTRS, mat4Identity, mat4LookAt, mat4Perspective } from "../engine/math.mjs";
import { loadGLB } from "../engine/glb-loader.mjs";
import { evaluateAnimations } from "../engine/animator.mjs";
import { KumoSkyPass } from "../engine/sky.mjs";
import { KumoRenderer } from "../engine/renderer.mjs";
import { useReducedMotion } from "../hooks/useReducedMotion";

// Progressive preload cache shared across stage mounts
const assetPromiseCache = new Map();
function loadGLBCached(url) {
  if (!assetPromiseCache.has(url)) {
    assetPromiseCache.set(url, loadGLB(url));
  }
  return assetPromiseCache.get(url);
}

// Build a huge, natural multi-layered 3D cloud sky bank using the user's uploaded cloud sprites
let naturalCloudBankPromise = null;
function loadNaturalCloudBank() {
  if (naturalCloudBankPromise) return naturalCloudBankPromise;

  const spriteUrls = [
    "/clouds/cloud-1.png",
    "/clouds/cloud-2.png",
    "/clouds/cloud-3.png",
    "/clouds/cloud-4.png",
    "/clouds/cloud-5.png",
    "/clouds/cloud-6.png",
  ];

  naturalCloudBankPromise = Promise.all(
    spriteUrls.map(async (url, i) => {
      const res = await fetch(url);
      const blob = await res.blob();
      const bitmap = await createImageBitmap(blob);
      return { name: `cloud_sprite_${i}`, mimeType: "image/png", bytes: null, bitmap };
    })
  ).then((images) => {
    const materials = images.map((_, idx) => ({
      name: `natural_cloud_mat_${idx}`,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 0.94],
        metallicFactor: 0,
        roughnessFactor: 1,
      },
      baseColorImageIndex: idx,
      emissiveFactor: [0, 0, 0],
      alphaMode: "BLEND",
      alphaCutoff: 0.01,
      doubleSided: true,
      extras: {
        kumo: {
          shaderType: "cloud_sprite",
          rimStrength: 0.1,
          outline: false,
        },
      },
    }));

    // Unit quad centered at origin, facing +Z and -Z (doubleSided)
    const positions = new Float32Array([
      -0.5, -0.5, 0,
       0.5, -0.5, 0,
       0.5,  0.5, 0,
      -0.5,  0.5, 0,
    ]);
    const normals = new Float32Array([
      0, 0, 1,
      0, 0, 1,
      0, 0, 1,
      0, 0, 1,
    ]);
    const colors = new Float32Array([
      1, 1, 1, 1,
      1, 1, 1, 1,
      1, 1, 1, 1,
      1, 1, 1, 1,
    ]);
    const uvs = new Float32Array([
      0, 1,
      1, 1,
      1, 0,
      0, 0,
    ]);
    const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);

    const meshes = materials.map((_, matIdx) => ({
      name: `CloudQuad_${matIdx}`,
      primitives: [
        {
          attributes: {
            POSITION: positions,
            NORMAL: normals,
            COLOR_0: colors,
            TEXCOORD_0: uvs,
          },
          indices,
          material: matIdx,
          mode: 4,
          vertexCount: 4,
        },
      ],
    }));

    // 26 large overlapping volumetric clouds stacked naturally behind the skyline (-Z)
    // AND across the opposite horizon (+Z) so orbiting 180 deg around Miku always shows rich natural clouds!
    const cloudPlacements = [
      // Towering main cumulus bank straight ahead down the avenue (-Z)
      { m: 4, pos: [0, 26, -78], scale: [46, 23, 1], speed: 0.35 },
      { m: 0, pos: [-16, 32, -84], scale: [42, 19, 1], speed: 0.28 },
      { m: 2, pos: [18, 30, -82], scale: [40, 21, 1], speed: 0.32 },
      { m: 4, pos: [4, 38, -90], scale: [50, 25, 1], speed: 0.24 },
      { m: 0, pos: [-8, 22, -70], scale: [38, 17, 1], speed: 0.40 },
      { m: 2, pos: [12, 20, -68], scale: [36, 18, 1], speed: 0.38 },
      { m: 4, pos: [-24, 24, -76], scale: [44, 22, 1], speed: 0.30 },
      { m: 4, pos: [26, 25, -75], scale: [44, 22, 1], speed: 0.31 },
      { m: 1, pos: [-4, 44, -92], scale: [34, 15, 1], speed: 0.22 },
      { m: 3, pos: [14, 42, -94], scale: [36, 18, 1], speed: 0.25 },
      { m: 5, pos: [-20, 39, -88], scale: [35, 18, 1], speed: 0.26 },
      { m: 0, pos: [2, 17, -64], scale: [32, 15, 1], speed: 0.44 },
      { m: 4, pos: [-12, 35, -80], scale: [40, 20, 1], speed: 0.29 },
      { m: 2, pos: [8, 34, -79], scale: [38, 19, 1], speed: 0.33 },
      { m: 0, pos: [-32, 30, -86], scale: [44, 20, 1], speed: 0.27 },
      { m: 4, pos: [34, 31, -85], scale: [46, 22, 1], speed: 0.28 },
      // Soft high wispy clouds overhead
      { m: 1, pos: [-14, 42, -46], scale: [30, 13, 1], speed: 0.42 },
      { m: 3, pos: [16, 40, -48], scale: [32, 15, 1], speed: 0.39 },
      // Opposite horizon (+Z) so orbiting to the front of Miku frames lush clouds behind her too
      { m: 4, pos: [0, 22, 58], scale: [44, 22, 1], speed: -0.30 },
      { m: 0, pos: [-18, 28, 64], scale: [40, 18, 1], speed: -0.26 },
      { m: 2, pos: [18, 26, 62], scale: [38, 19, 1], speed: -0.29 },
      { m: 4, pos: [6, 33, 70], scale: [46, 23, 1], speed: -0.22 },
      { m: 3, pos: [-10, 18, 52], scale: [34, 16, 1], speed: -0.34 },
      { m: 5, pos: [14, 19, 54], scale: [34, 17, 1], speed: -0.33 },
      { m: 1, pos: [-4, 37, 68], scale: [32, 14, 1], speed: -0.25 },
      { m: 0, pos: [24, 22, 56], scale: [38, 17, 1], speed: -0.28 },
    ];

    const nodes = cloudPlacements.map((cfg, idx) => {
      const t = new Float32Array(cfg.pos);
      const r = new Float32Array([0, 0, 0, 1]);
      const s = new Float32Array(cfg.scale);
      const localMatrix = mat4FromTRS(t, r, s);
      return {
        name: `natural_cloud_${idx}`,
        mesh: cfg.m,
        children: [],
        baseTranslation: new Float32Array(t),
        baseRotation: new Float32Array(r),
        baseScale: new Float32Array(s),
        translation: t,
        rotation: r,
        scale: s,
        localMatrix,
        worldMatrix: new Float32Array(localMatrix),
        driftSpeed: cfg.speed,
        phase: idx * 0.9,
      };
    });

    return {
      json: {},
      scenes: [{ name: "NaturalClouds", nodes: nodes.map((_, i) => i) }],
      nodes,
      meshes,
      materials,
      images,
      textures: images.map((_, i) => ({ source: i, sampler: null })),
      animations: [],
      isNaturalCloudBank: true,
    };
  });

  return naturalCloudBankPromise;
}

const MODE_ASSETS = {
  street: [
    { id: "buildings", url: "/assets/buildings.glb", translation: [0, 0, 0] },
    { id: "sceneElements", url: "/assets/scene-elements.glb", translation: [0, 0, 0] },
    { id: "naturalClouds", naturalClouds: true, translation: [0, 0, 0] },
  ],
  character: [
    // Full city buildings + all 14 stylized autumn oak trees + natural EPS clouds surrounding Miku!
    { id: "buildings", url: "/assets/buildings.glb", translation: [0, 0, 0] },
    { id: "sceneElements", url: "/assets/scene-elements.glb", translation: [0, 0, 0] },
    { id: "naturalClouds", naturalClouds: true, translation: [0, 0, 0] },
    { id: "miku", url: "/assets/miku.glb", translation: [-1.85, 0.14, 5.4] },
  ],
};

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export default function WebGLStage({ mode = "street", progressRef }) {
  const reducedMotion = useReducedMotion();
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl2", {
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    if (!gl) return;

    let disposed = false;
    let rafId = 0;

    const isMobile = window.innerWidth < 768;
    const maxDpr = isMobile ? 1.25 : 1.75;

    const syncSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const w = Math.max(1, Math.round((canvas.clientWidth || window.innerWidth) * dpr));
      const h = Math.max(1, Math.round((canvas.clientHeight || window.innerHeight) * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    syncSize();
    window.addEventListener("resize", syncSize);

    let skyPass = null;
    let renderer = null;
    try {
      skyPass = new KumoSkyPass(gl);
      renderer = new KumoRenderer(gl);
    } catch {
      return;
    }

    const entries = MODE_ASSETS[mode] || MODE_ASSETS.street;
    let sceneEntries = [];

    Promise.all(
      entries.map(async (entry) => {
        const asset = entry.naturalClouds
          ? await loadNaturalCloudBank()
          : await loadGLBCached(entry.url);
        if (disposed) return null;
        renderer.uploadAsset(asset);
        return {
          id: entry.id,
          asset,
          rootMatrix: mat4FromTRS(entry.translation, [0, 0, 0, 1], [1, 1, 1]),
        };
      })
    )
      .then((loaded) => {
        if (disposed) return;
        sceneEntries = loaded.filter(Boolean);
        let startMs = null;

        const renderFrame = (nowMs) => {
          if (disposed) return;
          if (startMs === null) startMs = nowMs;
          const elapsed = reducedMotion ? 0 : (nowMs - startMs) * 0.001;
          const p = Math.max(0, Math.min(1, progressRef?.current ?? 0));

          syncSize();
          const aspect = canvas.width / Math.max(1, canvas.height);

          let camPos;
          let camTarget;
          let fovDeg;

          if (mode === "character") {
            // Miku stands on the sunlit avenue at [-1.85, 0.14, 5.4] facing -Z
            // Orbit smoothly from behind her (angle = PI -> +Z) around the right (street side)
            // to the front (angle = 0 -> -Z), at waist height (y = 1.06m), tilted slightly upward!
            const mx = -1.85;
            const my = 0.14;
            const mz = 5.4;
            const angle = lerp(Math.PI, 0.0, p);
            const radius = lerp(2.15, 1.85, p);
            const camX = mx + Math.sin(angle) * radius;
            const camZ = mz - Math.cos(angle) * radius;
            camPos = [camX, my + 0.92, camZ];
            camTarget = [mx, my + lerp(1.42, 1.54, p), mz];
            fovDeg = 42;
          } else {
            // Street: camera glides forward along the tree- and building-lined morning avenue
            camPos = [
              Math.sin(p * Math.PI) * 0.35,
              lerp(3.5, 4.4, p),
              lerp(10.8, -16.5, p),
            ];
            camTarget = [0.0, lerp(4.7, 6.4, p), lerp(-28.0, -56.0, p)];
            fovDeg = lerp(45, 48, p);
          }

          const viewMatrix = mat4LookAt(camPos, camTarget, [0, 1, 0]);
          const projMatrix = mat4Perspective((fovDeg * Math.PI) / 180, aspect, 0.12, 340.0);

          for (let i = 0; i < sceneEntries.length; i++) {
            const se = sceneEntries[i];
            if (se.asset.isNaturalCloudBank) {
              // Gentle organic drift for all 26 natural cloud sprites
              for (const n of se.asset.nodes) {
                const dx = Math.sin(elapsed * 0.18 + n.phase) * 1.4 + p * n.driftSpeed * 4.0;
                const dy = Math.cos(elapsed * 0.14 + n.phase) * 0.45;
                n.translation[0] = n.baseTranslation[0] + dx;
                n.translation[1] = n.baseTranslation[1] + dy;
                n.worldMatrix = mat4FromTRS(n.translation, n.baseRotation, n.baseScale);
              }
            } else if (se.asset.animations && se.asset.animations.length > 0) {
              evaluateAnimations(se.asset, elapsed + p * 3.0);
            }
          }

          gl.depthMask(true);
          gl.clearColor(0.31, 0.545, 0.76, 1.0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

          skyPass.render(viewMatrix, projMatrix, elapsed + p * 1.5);
          renderer.render(sceneEntries, viewMatrix, projMatrix, camPos, elapsed);

          if (!reducedMotion) {
            rafId = requestAnimationFrame(renderFrame);
          }
        };

        rafId = requestAnimationFrame(renderFrame);
      })
      .catch(() => {});

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", syncSize);
      try {
        renderer?.dispose();
        skyPass?.dispose?.();
      } catch {
        // ignore cleanup errors
      }
    };
  }, [mode, progressRef, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-label={mode === "character" ? "3D Character Orbit" : "3D Morning City Street"}
      className="block h-full w-full"
    />
  );
}
