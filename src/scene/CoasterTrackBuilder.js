Import * as THREE from 'three';
import {
  createAsphaltRoadTexture,
  createCheckeredGantryTexture,
} from './ProceduralTextures.js';

let cachedSplineSamples = null;
let cachedV4TrackTextures = null;

function upgradeTextureIfPresent(targetTex, urls, isSRGB = false) {
  const urlList = Array.isArray(urls) ? urls : [urls];
  (async () => {
    for (const url of urlList) {
      try {
        const head = await fetch(url, { method: 'HEAD' });
        if (!head.ok) continue;
        const ct = head.headers.get('content-type') || '';
        if (ct.includes('text/html')) continue;

        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
          img.src = url;
        });
        targetTex.dispose();
        targetTex.image = img;
        if (isSRGB) {
          targetTex.colorSpace = THREE.SRGBColorSpace;
        }
        targetTex.needsUpdate = true;
        return;
      } catch {
      }
    }
  })();
}

export function getTrackAsphaltV4Textures() {
  if (cachedV4TrackTextures) {
    return cachedV4TrackTextures;
  }

  const w = 512;
  const h = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const aCtx = albedoCanvas.getContext('2d');
  const aImg = aCtx.createImageData(w, h);
  const aData = aImg.data;

  const normCanvas = document.createElement('canvas');
  normCanvas.width = w;
  normCanvas.height = h;
  const nCtx = normCanvas.getContext('2d');
  const nImg = nCtx.createImageData(w, h);
  const nData = nImg.data;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d');
  const rImg = rCtx.createImageData(w, h);
  const rData = rImg.data;

  function hash2i(ix, iy) {
    let n = (ix * 374761393 + iy * 668265263) ^ 0x5bf03635;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295.0;
  }

  function valueNoise2D(px, py, scale) {
    const sx = px / scale;
    const sy = py / scale;
    const ix = Math.floor(sx);
    const iy = Math.floor(sy);
    const fx = sx - ix;
    const fy = sy - iy;
    const ux = fx * fx * (3.0 - 2.0 * fx);
    const uy = fy * fy * (3.0 - 2.0 * fy);
    const x0 = ix & 511;
    const x1 = (ix + 1) & 511;
    const y0 = iy & 511;
    const y1 = (iy + 1) & 511;
    const c00 = hash2i(x0, y0);
    const c10 = hash2i(x1, y0);
    const c01 = hash2i(x0, y1);
    const c11 = hash2i(x1, y1);
    return (c00 * (1 - ux) + c10 * ux) * (1 - uy) + (c01 * (1 - ux) + c11 * ux) * uy;
  }

  function pebbleHeight(px, py) {
    const n1 = valueNoise2D(px, py, 3.2);
    const n2 = valueNoise2D(px + 113, py + 257, 1.7);
    const n3 = hash2i(px & 511, py & 511);
    const pebble = Math.pow(Math.max(0, (n1 - 0.34) * 1.52), 1.28);
    const grit = Math.pow(Math.max(0, (n2 - 0.44) * 1.82), 1.38);
    return THREE.MathUtils.clamp(0.16 + 0.50 * pebble + 0.26 * grit + 0.08 * n3, 0.0, 1.0);
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;

      const h0 = pebbleHeight(x, y);
      const hx = pebbleHeight(x + 1, y);
      const hy = pebbleHeight(x, y + 1);

      const baseVal = 13 + h0 * 64;

      aData[idx + 0] = Math.round(THREE.MathUtils.clamp(baseVal, 10, 94));
      aData[idx + 1] = Math.round(THREE.MathUtils.clamp(baseVal + 2, 11, 97));
      aData[idx + 2] = Math.round(THREE.MathUtils.clamp(baseVal + 4, 13, 104));
      aData[idx + 3] = 255;

      const stoneDx = (hx - h0) * 3.3;
      const stoneDy = (hy - h0) * 3.3;
      const nx = THREE.MathUtils.clamp(stoneDx * 0.5 + 0.5, 0.10, 0.90);
      const ny = THREE.MathUtils.clamp(stoneDy * 0.5 + 0.5, 0.10, 0.90);

      nData[idx + 0] = Math.round(nx * 255);
      nData[idx + 1] = Math.round(ny * 255);
      nData[idx + 2] = 240;
      nData[idx + 3] = 255;

      const roughVal = THREE.MathUtils.clamp(
        0.94 - 0.34 * (h0 - 0.24),
        0.60,
        0.96
      );
      const rByte = Math.round(roughVal * 255);
      rData[idx + 0] = rByte;
      rData[idx + 1] = rByte;
      rData[idx + 2] = rByte;
      rData[idx + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const trackAsphaltAlbedoTex = new THREE.CanvasTexture(albedoCanvas);
  trackAsphaltAlbedoTex.colorSpace = THREE.SRGBColorSpace;
  trackAsphaltAlbedoTex.wrapS = THREE.RepeatWrapping;
  trackAsphaltAlbedoTex.wrapT = THREE.RepeatWrapping;
  trackAsphaltAlbedoTex.anisotropy = 16;

  const trackAsphaltNormalTex = new THREE.CanvasTexture(normCanvas);
  trackAsphaltNormalTex.wrapS = THREE.RepeatWrapping;
  trackAsphaltNormalTex.wrapT = THREE.RepeatWrapping;
  trackAsphaltNormalTex.anisotropy = 16;

  const trackAsphaltRoughnessTex = new THREE.CanvasTexture(roughCanvas);
  trackAsphaltRoughnessTex.wrapS = THREE.RepeatWrapping;
  trackAsphaltRoughnessTex.wrapT = THREE.RepeatWrapping;
  trackAsphaltRoughnessTex.anisotropy = 16;

  cachedV4TrackTextures = {
    trackAsphaltAlbedoTex,
    trackAsphaltNormalTex,
    trackAsphaltRoughnessTex,
  };

  return cachedV4TrackTextures;
}

function ensureContinuousRoadwayUVs(geometry, forceRecompute = false) {
  if (!geometry || !geometry.attributes || !geometry.attributes.position) return;
  const posAttr = geometry.attributes.position;
  const count = posAttr.count;

  const existingUv = geometry.attributes.uv;
  if (!forceRecompute && existingUv && existingUv.count === count) {
    let hasNonZero = false;
    for (let i = 0; i < Math.min(count, 64); i++) {
      if (Math.abs(existingUv.getX(i)) > 1e-4 || Math.abs(existingUv.getY(i)) > 1e-4) {
        hasNonZero = true;
        break;
      }
    }
    if (hasNonZero) return;
  }

  const uvs = new Float32Array(count * 2);
  const samples = cachedSplineSamples;
  const n = samples ? samples.length : 0;

  if (n > 0) {
    const arcLen = new Float32Array(n + 1);
    for (let i = 0; i < n; i++) {
      const p0 = samples[i].position;
      const p1 = samples[(i + 1) % n].position;
      arcLen[i + 1] = arcLen[i] + Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    }

    let lastBestIdx = 0;
    for (let i = 0; i < count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);

      let bestIdx = lastBestIdx;
      let bestDistSq = Infinity;
      for (let off = -18; off <= 18; off++) {
        const idx = (lastBestIdx + off + n) % n;
        const sp = samples[idx].position;
        const dSq = (vx - sp[0]) ** 2 + (vy - sp[1]) ** 2 + (vz - sp[2]) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
      if (bestDistSq > 0.025 * 0.025) {
        for (let idx = 0; idx < n; idx += 2) {
          const sp = samples[idx].position;
          const dSq = (vx - sp[0]) ** 2 + (vy - sp[1]) ** 2 + (vz - sp[2]) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = idx;
          }
        }
      }
      lastBestIdx = bestIdx;
      const s = samples[bestIdx];
      const dx = vx - s.position[0];
      const dy = vy - s.position[1];
      const dz = vz - s.position[2];
      const uRight = dx * s.right[0] + dy * s.right[1] + dz * s.right[2];
      const uTan = dx * s.tangent[0] + dy * s.tangent[1] + dz * s.tangent[2];
      const exactArc = arcLen[bestIdx] + uTan;

      uvs[i * 2 + 0] = 0.5 + uRight / 0.0058;
      uvs[i * 2 + 1] = exactArc / 0.0058;
    }
  } else {
    for (let i = 0; i < count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      uvs[i * 2 + 0] = vx * 172.0;
      uvs[i * 2 + 1] = vz * 172.0;
    }
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.attributes.uv.needsUpdate = true;
}

function lowerTrackBumperAndRailHeight(geometry, heightScale = 0.50, recomputeNormals = false) {
  if (!geometry || !geometry.attributes || !geometry.attributes.position) return;
  if (geometry.userData && geometry.userData._bumperHeightScaled) return;
  geometry.userData = geometry.userData || {};
  geometry.userData._bumperHeightScaled = true;

  const samples = cachedSplineSamples;
  const n = samples ? samples.length : 0;
  if (n === 0) return;

  const posAttr = geometry.attributes.position;
  const count = posAttr.count;
  let lastBestIdx = 0;

  for (let i = 0; i < count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);

    let bestIdx = lastBestIdx;
    let bestDistSq = Infinity;
    for (let off = -18; off <= 18; off++) {
      const idx = (lastBestIdx + off + n) % n;
      const sp = samples[idx].position;
      const dSq = (vx - sp[0]) ** 2 + (vy - sp[1]) ** 2 + (vz - sp[2]) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = idx;
      }
    }
    if (bestDistSq > 0.025 * 0.025) {
      for (let idx = 0; idx < n; idx++) {
        const sp = samples[idx].position;
        const dSq = (vx - sp[0]) ** 2 + (vy - sp[1]) ** 2 + (vz - sp[2]) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }
    lastBestIdx = bestIdx;

    let bestPx = samples[bestIdx].position[0];
    let bestPy = samples[bestIdx].position[1];
    let bestPz = samples[bestIdx].position[2];
    let bestNx = samples[bestIdx].normal[0];
    let bestNy = samples[bestIdx].normal[1];
    let bestNz = samples[bestIdx].normal[2];
    let minSegDistSq = Infinity;

    for (const segStart of [(bestIdx - 1 + n) % n, bestIdx]) {
      const segEnd = (segStart + 1) % n;
      const p0 = samples[segStart].position;
      const p1 = samples[segEnd].position;
      const sx = p1[0] - p0[0];
      const sy = p1[1] - p0[1];
      const sz = p1[2] - p0[2];
      const segLenSq = sx * sx + sy * sy + sz * sz;
      const t =
        segLenSq > 1e-12
          ? Math.max(0.0, Math.min(1.0, ((vx - p0[0]) * sx + (vy - p0[1]) * sy + (vz - p0[2]) * sz) / segLenSq))
          : 0.0;
      const px = p0[0] + sx * t;
      const py = p0[1] + sy * t;
      const pz = p0[2] + sz * t;
      const dSq = (vx - px) ** 2 + (vy - py) ** 2 + (vz - pz) ** 2;
      if (dSq < minSegDistSq) {
        minSegDistSq = dSq;
        bestPx = px;
        bestPy = py;
        bestPz = pz;
        const n0 = samples[segStart].normal;
        const n1 = samples[segEnd].normal;
        const nx = n0[0] + (n1[0] - n0[0]) * t;
        const ny = n0[1] + (n1[1] - n0[1]) * t;
        const nz = n0[2] + (n1[2] - n0[2]) * t;
        const nLen = Math.hypot(nx, ny, nz) || 1.0;
        bestNx = nx / nLen;
        bestNy = ny / nLen;
        bestNz = nz / nLen;
      }
    }

    const vNorm = (vx - bestPx) * bestNx + (vy - bestPy) * bestNy + (vz - bestPz) * bestNz;
    if (vNorm > 0.00002) {
      const deltaH = (heightScale - 1.0) * vNorm;
      posAttr.setXYZ(i, vx + bestNx * deltaH, vy + bestNy * deltaH, vz + bestNz * deltaH);
    }
  }

  posAttr.needsUpdate = true;
  if (recomputeNormals) {
    geometry.computeVertexNormals();
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

function splitTrackMeshIntoSpatialChunks(mesh) {
  if (!mesh || !mesh.isMesh || !mesh.geometry || mesh.userData._spatialChunked) return;
  const geo = mesh.geometry;
  const posAttr = geo.attributes.position;
  if (!posAttr) return;

  const indexAttr = geo.index;
  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
  if (triCount < 2000) return;

  mesh.userData._spatialChunked = true;
  const buckets = [[], [], [], [], [], []];

  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3 + 0) : t * 3 + 0;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

    const cx = (posAttr.getX(i0) + posAttr.getX(i1) + posAttr.getX(i2)) / 3.0;
    const cz = (posAttr.getZ(i0) + posAttr.getZ(i1) + posAttr.getZ(i2)) / 3.0;

    const col = cx < -0.14 ? 0 : cx < 0.14 ? 1 : 2;
    const row = cz < 0.01 ? 0 : 1;
    buckets[row * 3 + col].push(i0, i1, i2);
  }

  const nonEmptyBuckets = buckets.filter((b) => b.length > 0);
  if (nonEmptyBuckets.length <= 1) return;

  const attrNames = Object.keys(geo.attributes);
  const chunkGeos = [];

  for (const triIndices of nonEmptyBuckets) {
    const remap = new Int32Array(posAttr.count).fill(-1);
    const uniqueOrigVerts = [];
    const newIndices = new Uint32Array(triIndices.length);

    for (let k = 0; k < triIndices.length; k++) {
      const origV = triIndices[k];
      let mappedV = remap[origV];
      if (mappedV === -1) {
        mappedV = uniqueOrigVerts.length;
        remap[origV] = mappedV;
        uniqueOrigVerts.push(origV);
      }
      newIndices[k] = mappedV;
    }

    const vCount = uniqueOrigVerts.length;
    const subGeo = new THREE.BufferGeometry();

    for (const name of attrNames) {
      const srcAttr = geo.attributes[name];
      const itemSize = srcAttr.itemSize;
      const ArrayType = srcAttr.array.constructor;
      const dstArr = new ArrayType(vCount * itemSize);
      const srcArr = srcAttr.array;

      for (let v = 0; v < vCount; v++) {
        const srcBase = uniqueOrigVerts[v] * itemSize;
        const dstBase = v * itemSize;
        for (let c = 0; c < itemSize; c++) {
          dstArr[dstBase + c] = srcArr[srcBase + c];
        }
      }
      subGeo.setAttribute(name, new THREE.BufferAttribute(dstArr, itemSize, srcAttr.normalized));
    }

    subGeo.setIndex(
      vCount < 65535
        ? new THREE.Uint16BufferAttribute(new Uint16Array(newIndices), 1)
        : new THREE.Uint32BufferAttribute(newIndices, 1)
    );
    subGeo.computeBoundingBox();
    subGeo.computeBoundingSphere();
    chunkGeos.push(subGeo);
  }

  const oldGeo = mesh.geometry;
  mesh.geometry = chunkGeos[0];
  mesh.frustumCulled = true;

  const parent = mesh.parent;
  if (parent) {
    for (let idx = 1; idx < chunkGeos.length; idx++) {
      const sibling = new THREE.Mesh(chunkGeos[idx], mesh.material);
      sibling.name = `${mesh.name}_Chunk${idx}`;
      sibling.position.copy(mesh.position);
      sibling.quaternion.copy(mesh.quaternion);
      sibling.scale.copy(mesh.scale);
      sibling.castShadow = mesh.castShadow;
      sibling.receiveShadow = mesh.receiveShadow;
      sibling.frustumCulled = true;
      sibling.userData._spatialChunked = true;
      parent.add(sibling);
    }
  }
  oldGeo.dispose();
}

export function calibrateTrackCoasterGlb(glbScene) {
  if (!glbScene) return;

  const meshesToChunk = [];

  glbScene.traverse((child) => {
    if (!child.isMesh) return;
    child.frustumCulled = true;

    const meshName = child.name || '';
    const isRibbonTrackMesh =
      meshName.includes('CoasterRoadwayMesh') ||
      meshName.includes('CoasterCurbsRed') ||
      meshName.includes('CoasterCurbsWhite') ||
      meshName.includes('CoasterSideRailsAndSpine');
    const isCoasterMesh =
      isRibbonTrackMesh ||
      meshName.includes('CoasterLatticeTrussColumns') ||
      meshName.includes('StartFinishGantry') ||
      meshName.includes('StartFinishTrussGantry');
    if (isRibbonTrackMesh) {
      child.castShadow = false;
      child.receiveShadow = false;
    } else if (meshName.includes('CoasterLatticeTrussColumns')) {
      child.castShadow = true;
      child.receiveShadow = false;
    } else if (isCoasterMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
    if (
      meshName.includes('CoasterCurbsRed') ||
      meshName.includes('CoasterCurbsWhite')
    ) {
      lowerTrackBumperAndRailHeight(child.geometry, 0.48, true);
      ensureContinuousRoadwayUVs(child.geometry);
    } else if (meshName.includes('CoasterSideRailsAndSpine')) {
      lowerTrackBumperAndRailHeight(child.geometry, 0.52, false);
    }

    if (
      !child.userData._spatialChunked &&
      (meshName.includes('CoasterLatticeTrussColumns') ||
        meshName.includes('CoasterSideRailsAndSpine') ||
        meshName.includes('CoasterRoadwayMesh') ||
        meshName.includes('CoasterCurbsRed') ||
        meshName.includes('CoasterCurbsWhite'))
    ) {
      meshesToChunk.push(child);
    }

    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of mats) {
      if (!mat) continue;
      const matName = mat.name || '';

      if (matName === 'Mat_MicroAsphalt' || (meshName.includes('CoasterRoadwayMesh') && matName !== 'Mat_LaneStripeWhite')) {
        ensureContinuousRoadwayUVs(child.geometry, true);
        const {
          trackAsphaltAlbedoTex,
          trackAsphaltNormalTex,
          trackAsphaltRoughnessTex,
        } = getTrackAsphaltV4Textures();
        trackAsphaltAlbedoTex.anisotropy = 8;
        trackAsphaltNormalTex.anisotropy = 8;
        trackAsphaltRoughnessTex.anisotropy = 8;
        mat.map = trackAsphaltAlbedoTex;
        mat.normalMap = trackAsphaltNormalTex;
        mat.normalScale = new THREE.Vector2(0.52, 0.52);
        mat.roughnessMap = trackAsphaltRoughnessTex;
        mat.roughness
