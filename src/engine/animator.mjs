import { mat4FromTRS, mat4Multiply, quatSlerp, vec3Lerp } from "./math.mjs";

function findKeyframeInterval(input, t) {
  let lo = 0;
  let hi = input.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1;
    if (input[mid] <= t) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return lo;
}

function getAnimationDuration(anim) {
  if (typeof anim.duration === "number" && anim.duration >= 0) {
    return anim.duration;
  }
  let maxT = 0;
  for (const s of anim.samplers || []) {
    const inp = s.input;
    if (inp && inp.length > 0 && inp[inp.length - 1] > maxT) {
      maxT = inp[inp.length - 1];
    }
  }
  return maxT;
}

export function evaluateAnimations(asset, timeSeconds = 0) {
  const nodes = asset?.nodes || [];
  if (nodes.length === 0) return;

  // Reset all nodes to their base TRS so un-animated properties are preserved
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const bt = node.baseTranslation || [0, 0, 0];
    const br = node.baseRotation || [0, 0, 0, 1];
    const bs = node.baseScale || [1, 1, 1];
    if (!node.translation) node.translation = new Float32Array(3);
    if (!node.rotation) node.rotation = new Float32Array(4);
    if (!node.scale) node.scale = new Float32Array(3);
    node.translation.set(bt);
    node.rotation.set(br);
    node.scale.set(bs);
  }

  const animations = asset.animations || [];
  for (let a = 0; a < animations.length; a++) {
    const anim = animations[a];
    const duration = getAnimationDuration(anim);
    const t =
      duration > 0
        ? ((timeSeconds % duration) + duration) % duration
        : 0;

    const samplers = anim.samplers || [];
    const channels = anim.channels || [];

    for (let c = 0; c < channels.length; c++) {
      const channel = channels[c];
      const nodeIdx = channel?.target?.node;
      const path = channel?.target?.path;
      const node = nodes[nodeIdx];
      const sampler = samplers[channel.sampler];
      if (!node || !sampler || !path) continue;

      const input = sampler.input;
      const output = sampler.output;
      if (!input || !output || input.length === 0) continue;

      const stride = path === "rotation" ? 4 : 3;
      if (path !== "translation" && path !== "rotation" && path !== "scale") {
        continue;
      }

      const lastIdx = input.length - 1;
      if (input.length === 1 || t <= input[0]) {
        const val = output.subarray(0, stride);
        node[path].set(val);
      } else if (t >= input[lastIdx]) {
        const base = lastIdx * stride;
        const val = output.subarray(base, base + stride);
        node[path].set(val);
      } else {
        const i0 = findKeyframeInterval(input, t);
        const i1 = Math.min(i0 + 1, lastIdx);
        const t0 = input[i0];
        const t1 = input[i1];
        const dt = t1 - t0;
        const alpha =
          sampler.interpolation === "STEP" || dt <= 1e-9
            ? 0
            : (t - t0) / dt;

        const v0 = output.subarray(i0 * stride, i0 * stride + stride);
        const v1 = output.subarray(i1 * stride, i1 * stride + stride);

        if (path === "rotation") {
          node.rotation = quatSlerp(v0, v1, alpha);
        } else {
          node[path] = vec3Lerp(v0, v1, alpha);
        }
      }
    }
  }

  // Recompute local matrices from evaluated TRS (preserve raw json matrix if un-animated)
  const rawNodes = asset.json?.nodes;
  const animatedSet = new Set();
  for (const anim of animations) {
    for (const ch of anim.channels || []) {
      if (ch?.target?.node !== undefined) animatedSet.add(ch.target.node);
    }
  }

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (rawNodes?.[i]?.matrix && !animatedSet.has(i)) {
      continue;
    }
    node.localMatrix = mat4FromTRS(node.translation, node.rotation, node.scale);
  }

  // Propagate worldMatrix across scene hierarchy
  function visit(nodeIndex, parentWorld) {
    const node = nodes[nodeIndex];
    if (!node) return;
    node.worldMatrix = parentWorld
      ? mat4Multiply(parentWorld, node.localMatrix)
      : new Float32Array(node.localMatrix);
    const children = node.children || [];
    for (let i = 0; i < children.length; i++) {
      visit(children[i], node.worldMatrix);
    }
  }

  const scenes = asset.scenes || [];
  if (scenes.length > 0) {
    for (let s = 0; s < scenes.length; s++) {
      const roots = scenes[s].nodes || [];
      for (let r = 0; r < roots.length; r++) {
        visit(roots[r], null);
      }
    }
  } else {
    const childSet = new Set();
    for (let i = 0; i < nodes.length; i++) {
      for (const c of nodes[i].children || []) childSet.add(c);
    }
    for (let i = 0; i < nodes.length; i++) {
      if (!childSet.has(i)) visit(i, null);
    }
  }
}
