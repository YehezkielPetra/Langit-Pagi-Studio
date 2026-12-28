import { mat4FromTRS, mat4Identity, mat4Multiply } from "./math.mjs";

const GLB_MAGIC = 0x46546c67; // "glTF"
const GLB_VERSION = 2;
const CHUNK_JSON = 0x4e4f534a; // "JSON"
const CHUNK_BIN = 0x004e4942; // "BIN\0"

const TYPE_COMPONENTS = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16,
};

const COMPONENT_INFO = {
  5120: { ArrayType: Int8Array, size: 1, read: (dv, o) => dv.getInt8(o) },
  5121: { ArrayType: Uint8Array, size: 1, read: (dv, o) => dv.getUint8(o) },
  5122: { ArrayType: Int16Array, size: 2, read: (dv, o) => dv.getInt16(o, true) },
  5123: { ArrayType: Uint16Array, size: 2, read: (dv, o) => dv.getUint16(o, true) },
  5125: { ArrayType: Uint32Array, size: 4, read: (dv, o) => dv.getUint32(o, true) },
  5126: { ArrayType: Float32Array, size: 4, read: (dv, o) => dv.getFloat32(o, true) },
};

function propagateWorldMatrices(nodes, roots) {
  function visit(nodeIndex, parentWorld) {
    const node = nodes[nodeIndex];
    if (!node) return;
    node.worldMatrix = parentWorld
      ? mat4Multiply(parentWorld, node.localMatrix)
      : new Float32Array(node.localMatrix);
    for (let i = 0; i < node.children.length; i++) {
      visit(node.children[i], node.worldMatrix);
    }
  }
  for (let i = 0; i < roots.length; i++) {
    visit(roots[i], null);
  }
}

export function parseGLB(bufferOrView) {
  let bytes;
  if (bufferOrView instanceof ArrayBuffer) {
    bytes = new Uint8Array(bufferOrView);
  } else if (ArrayBuffer.isView(bufferOrView)) {
    bytes = new Uint8Array(
      bufferOrView.buffer,
      bufferOrView.byteOffset,
      bufferOrView.byteLength
    );
  } else {
    throw new TypeError("parseGLB expects an ArrayBuffer or ArrayBufferView");
  }

  if (bytes.byteLength < 12) {
    throw new Error(`Invalid GLB: byteLength (${bytes.byteLength}) < 12`);
  }

  const headerView = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = headerView.getUint32(0, true);
  if (magic !== GLB_MAGIC) {
    throw new Error(`Invalid GLB magic: 0x${magic.toString(16)}`);
  }

  const version = headerView.getUint32(4, true);
  if (version !== GLB_VERSION) {
    throw new Error(`Unsupported GLB version: ${version}`);
  }

  const totalLength = headerView.getUint32(8, true);
  if (totalLength < 12 || totalLength > bytes.byteLength) {
    throw new Error(
      `Invalid GLB length: header reports ${totalLength}, buffer has ${bytes.byteLength}`
    );
  }

  let json = null;
  let binBytes = new Uint8Array(0);
  let offset = 12;

  while (offset + 8 <= totalLength) {
    const chunkLength = headerView.getUint32(offset, true);
    const chunkType = headerView.getUint32(offset + 4, true);
    const chunkDataStart = offset + 8;
    const chunkDataEnd = chunkDataStart + chunkLength;

    if (chunkDataEnd > totalLength) {
      throw new Error(
        `GLB chunk overruns file length (end=${chunkDataEnd}, total=${totalLength})`
      );
    }

    if (chunkType === CHUNK_JSON) {
      const jsonSlice = bytes.subarray(chunkDataStart, chunkDataEnd);
      const jsonText = new TextDecoder("utf-8").decode(jsonSlice);
      json = JSON.parse(jsonText);
    } else if (chunkType === CHUNK_BIN) {
      binBytes = bytes.subarray(chunkDataStart, chunkDataEnd);
    }

    offset = chunkDataEnd;
  }

  if (!json) {
    throw new Error("Invalid GLB: missing JSON chunk");
  }

  const bufferViews = json.bufferViews || [];
  const accessors = json.accessors || [];
  const accessorCache = new Array(accessors.length);

  function extractAccessor(accessorIndex) {
    if (accessorIndex === undefined || accessorIndex === null) return null;
    if (accessorCache[accessorIndex]) return accessorCache[accessorIndex];

    const accessor = accessors[accessorIndex];
    if (!accessor) {
      throw new Error(`Missing accessor index ${accessorIndex}`);
    }

    const componentCount = TYPE_COMPONENTS[accessor.type];
    if (!componentCount) {
      throw new Error(`Unsupported accessor type: ${accessor.type}`);
    }
    const compInfo = COMPONENT_INFO[accessor.componentType];
    if (!compInfo) {
      throw new Error(`Unsupported componentType: ${accessor.componentType}`);
    }

    const count = accessor.count || 0;
    const totalElements = count * componentCount;
    const out = new compInfo.ArrayType(totalElements);

    if (accessor.bufferView === undefined || accessor.bufferView === null) {
      accessorCache[accessorIndex] = out;
      return out;
    }

    const bv = bufferViews[accessor.bufferView];
    if (!bv) {
      throw new Error(`Missing bufferView index ${accessor.bufferView}`);
    }

    const bvOffset = bv.byteOffset || 0;
    const accOffset = accessor.byteOffset || 0;
    const startOffset = bvOffset + accOffset;
    const elementBytes = componentCount * compInfo.size;
    const stride = bv.byteStride && bv.byteStride > 0 ? bv.byteStride : elementBytes;

    if (count > 0) {
      const requiredEnd = startOffset + (count - 1) * stride + elementBytes;
      if (requiredEnd > binBytes.byteLength) {
        throw new Error(
          `Accessor ${accessorIndex} out of BIN bounds (need ${requiredEnd}, have ${binBytes.byteLength})`
        );
      }
    }

    const absByteOffset = binBytes.byteOffset + startOffset;
    if (stride === elementBytes && absByteOffset % compInfo.size === 0) {
      const view = new compInfo.ArrayType(
        binBytes.buffer,
        absByteOffset,
        totalElements
      );
      out.set(view);
    } else {
      const dv = new DataView(
        binBytes.buffer,
        binBytes.byteOffset,
        binBytes.byteLength
      );
      for (let i = 0; i < count; i++) {
        const elemBase = startOffset + i * stride;
        const dstBase = i * componentCount;
        for (let c = 0; c < componentCount; c++) {
          out[dstBase + c] = compInfo.read(dv, elemBase + c * compInfo.size);
        }
      }
    }

    accessorCache[accessorIndex] = out;
    return out;
  }

  const images = (json.images || []).map((img, i) => {
    let bytes = null;
    if (img.bufferView !== undefined && img.bufferView !== null) {
      const bv = bufferViews[img.bufferView];
      if (bv) {
        const start = bv.byteOffset || 0;
        const len = bv.byteLength || 0;
        bytes = binBytes.slice(start, start + len);
      }
    }
    return {
      name: img.name ?? `image_${i}`,
      mimeType: img.mimeType ?? "image/png",
      bytes,
      bitmap: null,
    };
  });

  const textures = (json.textures || []).map((tex) => ({
    source: tex.source ?? null,
    sampler: tex.sampler ?? null,
  }));

  const materials = (json.materials || []).map((mat, i) => {
    const pbr = mat.pbrMetallicRoughness || {};
    const bct = pbr.baseColorTexture;
    let baseColorImageIndex = null;
    if (bct && bct.index !== undefined && textures[bct.index]) {
      baseColorImageIndex = textures[bct.index].source;
    }
    return {
      name: mat.name ?? `material_${i}`,
      pbrMetallicRoughness: {
        baseColorFactor: pbr.baseColorFactor ? [...pbr.baseColorFactor] : [1, 1, 1, 1],
        metallicFactor: pbr.metallicFactor ?? 0,
        roughnessFactor: pbr.roughnessFactor ?? 1,
      },
      baseColorImageIndex,
      emissiveFactor: mat.emissiveFactor ? [...mat.emissiveFactor] : [0, 0, 0],
      alphaMode: mat.alphaMode ?? "OPAQUE",
      alphaCutoff: mat.alphaCutoff ?? 0.5,
      doubleSided: Boolean(mat.doubleSided),
      extras: mat.extras ? structuredClone(mat.extras) : {},
    };
  });

  const meshes = (json.meshes || []).map((mesh, i) => {
    const primitives = (mesh.primitives || []).map((prim) => {
      const attributes = {};
      let vertexCount = 0;
      const rawAttrs = prim.attributes || {};
      for (const [semantic, accIdx] of Object.entries(rawAttrs)) {
        attributes[semantic] = extractAccessor(accIdx);
        if (semantic === "POSITION" || vertexCount === 0) {
          vertexCount = accessors[accIdx]?.count || 0;
        }
      }
      const indices =
        prim.indices !== undefined && prim.indices !== null
          ? extractAccessor(prim.indices)
          : null;
      return {
        attributes,
        indices,
        material: prim.material !== undefined ? prim.material : 0,
        mode: prim.mode !== undefined ? prim.mode : 4,
        vertexCount,
      };
    });
    return {
      name: mesh.name ?? `mesh_${i}`,
      primitives,
    };
  });

  const nodes = (json.nodes || []).map((n, i) => {
    const baseTranslation = new Float32Array(n.translation ?? [0, 0, 0]);
    const baseRotation = new Float32Array(n.rotation ?? [0, 0, 0, 1]);
    const baseScale = new Float32Array(n.scale ?? [1, 1, 1]);
    const translation = new Float32Array(baseTranslation);
    const rotation = new Float32Array(baseRotation);
    const scale = new Float32Array(baseScale);
    const localMatrix = n.matrix
      ? new Float32Array(n.matrix)
      : mat4FromTRS(translation, rotation, scale);

    return {
      name: n.name ?? `node_${i}`,
      mesh: n.mesh,
      children: Array.isArray(n.children) ? n.children.slice() : [],
      baseTranslation,
      baseRotation,
      baseScale,
      translation,
      rotation,
      scale,
      localMatrix,
      worldMatrix: mat4Identity(),
    };
  });

  const scenes = (json.scenes || []).map((s, i) => ({
    name: s.name ?? `scene_${i}`,
    nodes: Array.isArray(s.nodes) ? s.nodes.slice() : [],
  }));

  if (scenes.length === 0 && nodes.length > 0) {
    const childSet = new Set();
    for (const n of nodes) {
      for (const c of n.children) childSet.add(c);
    }
    const roots = [];
    for (let i = 0; i < nodes.length; i++) {
      if (!childSet.has(i)) roots.push(i);
    }
    scenes.push({ name: "scene_0", nodes: roots });
  }

  for (const scene of scenes) {
    propagateWorldMatrices(nodes, scene.nodes);
  }

  const animations = (json.animations || []).map((anim, i) => {
    let duration = 0;
    const samplers = (anim.samplers || []).map((s) => {
      const input = extractAccessor(s.input) || new Float32Array(0);
      const output = extractAccessor(s.output) || new Float32Array(0);
      for (let k = 0; k < input.length; k++) {
        if (input[k] > duration) duration = input[k];
      }
      return {
        input,
        output,
        interpolation: s.interpolation ?? "LINEAR",
      };
    });

    const channels = (anim.channels || []).map((ch) => ({
      sampler: ch.sampler,
      target: {
        node: ch.target?.node,
        path: ch.target?.path,
      },
    }));

    return {
      name: anim.name ?? `animation_${i}`,
      duration,
      samplers,
      channels,
    };
  });

  return {
    json,
    scenes,
    nodes,
    meshes,
    materials,
    images,
    textures,
    animations,
  };
}

export async function loadGLB(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `Failed to load GLB "${url}": ${response.status} ${response.statusText}`
    );
  }
  const buffer = await response.arrayBuffer();
  const asset = parseGLB(buffer);

  // Decode embedded glTF images (PNG/JPEG) into ImageBitmaps for WebGL2 textures
  if (asset.images && asset.images.length > 0 && typeof createImageBitmap === "function") {
    await Promise.all(
      asset.images.map(async (img) => {
        if (!img.bytes || img.bytes.byteLength === 0) return;
        try {
          const blob = new Blob([img.bytes], { type: img.mimeType || "image/png" });
          img.bitmap = await createImageBitmap(blob);
        } catch {
          img.bitmap = null;
        }
      })
    );
  }

  return asset;
}
