import type { LandmarkPoint } from '../types/avatar';

export interface Prepared3DPortrait {
  rgbCanvas: HTMLCanvasElement; // Opaque RGB (alpha = 255)
  bgCanvas: HTMLCanvasElement;
  personMask: Float32Array; // [0..1] at width x height
  width: number;
  height: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function buildFallbackMask(
  w: number,
  h: number,
  landmarks: LandmarkPoint[],
): Float32Array {
  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (let i = 0; i < Math.min(468, landmarks.length); i++) {
    const p = landmarks[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const rx = Math.max(0.1, (maxX - minX) * 0.85);
  const ry = Math.max(0.12, (maxY - minY) * 0.82);

  const mask = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const ny = y / h;
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const headD = Math.hypot((nx - cx) / rx, (ny - (cy - ry * 0.12)) / (ry * 1.1));
      const torsoY = (ny - (cy + ry * 0.85)) / (ry * 1.35);
      const torsoX = (nx - cx) / (rx * 1.85);
      const torsoD = ny > cy + ry * 0.4 ? Math.hypot(torsoX, Math.max(0, torsoY) * 0.5) : 2;
      const d = Math.min(headD, torsoD);
      mask[y * w + x] = 1 - smoothstep(0.88, 1.06, d);
    }
  }
  return mask;
}

/**
 * Separates the uploaded portrait into:
 * 1) An opaque RGB foreground canvas + clean Float32Array person mask
 * 2) A cleanly inpainted static background plate.
 */
export function preparePortraitLayers(
  image: HTMLImageElement,
  landmarks: LandmarkPoint[],
  segResult: { mask: Float32Array; width: number; height: number } | null,
): Prepared3DPortrait {
  const maxTexDim = 1024;
  const scale = Math.min(1, maxTexDim / Math.max(image.naturalWidth, image.naturalHeight));
  const w = Math.max(64, Math.round(image.naturalWidth * scale));
  const h = Math.max(64, Math.round(image.naturalHeight * scale));

  const rgbCanvas = document.createElement('canvas');
  rgbCanvas.width = w;
  rgbCanvas.height = h;
  const srcCtx = rgbCanvas.getContext('2d')!;
  srcCtx.drawImage(image, 0, 0, w, h);
  const srcImg = srcCtx.getImageData(0, 0, w, h);
  const srcData = srcImg.data;

  const personMask = new Float32Array(w * h);
  const rawSegMask = new Float32Array(w * h);
  if (segResult && segResult.mask.length > 0) {
    const mw = segResult.width;
    const mh = segResult.height;
    const mData = segResult.mask;

    let fMinX = 1;
    let fMaxX = 0;
    let fMinY = 1;
    let fMaxY = 0;
    for (let i = 0; i < Math.min(468, landmarks.length); i++) {
      const p = landmarks[i];
      if (p.x < fMinX) fMinX = p.x;
      if (p.x > fMaxX) fMaxX = p.x;
      if (p.y < fMinY) fMinY = p.y;
      if (p.y > fMaxY) fMaxY = p.y;
    }
    const fCx = (fMinX + fMaxX) * 0.5;
    const fCy = (fMinY + fMaxY) * 0.5;
    const fRx = Math.max(0.04, (fMaxX - fMinX) * 0.45);
    const fRy = Math.max(0.05, (fMaxY - fMinY) * 0.45);

    for (let y = 0; y < h; y++) {
      const sy = (y / (h - 1)) * (mh - 1);
      const y0 = Math.floor(sy);
      const y1 = Math.min(mh - 1, y0 + 1);
      const fy = sy - y0;
      const ny = y / h;

      for (let x = 0; x < w; x++) {
        const sx = (x / (w - 1)) * (mw - 1);
        const x0 = Math.floor(sx);
        const x1 = Math.min(mw - 1, x0 + 1);
        const fx = sx - x0;

        const m00 = mData[y0 * mw + x0];
        const m10 = mData[y0 * mw + x1];
        const m01 = mData[y1 * mw + x0];
        const m11 = mData[y1 * mw + x1];
        const interp = (m00 * (1 - fx) + m10 * fx) * (1 - fy) + (m01 * (1 - fx) + m11 * fx) * fy;

        rawSegMask[y * w + x] = interp;
        // Tighter foreground alpha trims dark background halo around hair & shoulders
        let alpha = smoothstep(0.56, 0.90, interp);
        const nx = x / w;
        const faceDist = Math.hypot((nx - fCx) / fRx, (ny - fCy) / fRy);
        if (faceDist < 0.92) {
          alpha = 1.0;
          rawSegMask[y * w + x] = 1.0;
        }
        personMask[y * w + x] = alpha;
      }
    }
  } else {
    const fb = buildFallbackMask(w, h, landmarks);
    personMask.set(fb);
    rawSegMask.set(fb);
  }

  // Cleanly inpainted background plate: dilate exclusion mask generously (11px on 160px grid)
  // so dark hair/sweater fringe NEVER enters the background fill!
  const bgW = Math.min(160, w);
  const bgH = Math.max(32, Math.round((bgW * h) / w));

  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = bgW;
  smallCanvas.height = bgH;
  const smallCtx = smallCanvas.getContext('2d')!;
  smallCtx.drawImage(rgbCanvas, 0, 0, bgW, bgH);
  const smallImg = smallCtx.getImageData(0, 0, bgW, bgH);
  const smallPx = smallImg.data;

  const known = new Uint8Array(bgW * bgH);
  const workR = new Float32Array(bgW * bgH);
  const workG = new Float32Array(bgW * bgH);
  const workB = new Float32Array(bgW * bgH);

  const smallMask = new Float32Array(bgW * bgH);
  for (let y = 0; y < bgH; y++) {
    const sy = Math.min(h - 1, Math.round((y / bgH) * h));
    for (let x = 0; x < bgW; x++) {
      const sx = Math.min(w - 1, Math.round((x / bgW) * w));
      smallMask[y * bgW + x] = rawSegMask[sy * w + sx];
    }
  }

  // Compute safe reference wall luminance from extreme top-left & top-right corners
  let wallR = 0;
  let wallG = 0;
  let wallB = 0;
  let wallN = 0;
  for (let y = 0; y < Math.floor(bgH * 0.25); y++) {
    for (let x = 0; x < bgW; x++) {
      if (x > bgW * 0.14 && x < bgW * 0.86) continue;
      const idx = y * bgW + x;
      if (smallMask[idx] < 0.02) {
        const p4 = idx * 4;
        wallR += smallPx[p4];
        wallG += smallPx[p4 + 1];
        wallB += smallPx[p4 + 2];
        wallN++;
      }
    }
  }
  const refLuma = wallN > 0 ? (wallR + wallG + wallB) / (3 * wallN) : 85;

  const dilateR = 11;
  for (let y = 0; y < bgH; y++) {
    for (let x = 0; x < bgW; x++) {
      let maxNeighborMask = 0;
      for (let dy = -dilateR; dy <= dilateR; dy++) {
        const ny = clamp(y + dy, 0, bgH - 1);
        for (let dx = -dilateR; dx <= dilateR; dx++) {
          const nx = clamp(x + dx, 0, bgW - 1);
          const mv = smallMask[ny * bgW + nx];
          if (mv > maxNeighborMask) maxNeighborMask = mv;
        }
      }
      const idx = y * bgW + x;
      const p4 = idx * 4;
      const luma = (smallPx[p4] + smallPx[p4 + 1] + smallPx[p4 + 2]) / 3;
      const notDarkFringe = luma >= refLuma * 0.58 || maxNeighborMask < 0.005;
      if (maxNeighborMask < 0.03 && notDarkFringe) {
        known[idx] = 1;
        workR[idx] = smallPx[p4];
        workG[idx] = smallPx[p4 + 1];
        workB[idx] = smallPx[p4 + 2];
      }
    }
  }

  let bgSumR = 0;
  let bgSumG = 0;
  let bgSumB = 0;
  let bgCount = 0;
  for (let i = 0; i < bgW * bgH; i++) {
    if (known[i]) {
      bgSumR += workR[i];
      bgSumG += workG[i];
      bgSumB += workB[i];
      bgCount++;
    }
  }
  const avgR = bgCount > 0 ? bgSumR / bgCount : wallN > 0 ? wallR / wallN : 80;
  const avgG = bgCount > 0 ? bgSumG / bgCount : wallN > 0 ? wallG / wallN : 80;
  const avgB = bgCount > 0 ? bgSumB / bgCount : wallN > 0 ? wallB / wallN : 84;
  if (bgCount === 0) {
    workR.fill(avgR);
    workG.fill(avgG);
    workB.fill(avgB);
  }

  const filled = new Uint8Array(known);
  const nextFilled = new Uint8Array(known);
  const nextR = new Float32Array(workR);
  const nextG = new Float32Array(workG);
  const nextB = new Float32Array(workB);

  const passes = Math.max(48, Math.ceil(bgW * 0.6));
  for (let pass = 0; pass < passes; pass++) {
    for (let y = 0; y < bgH; y++) {
      for (let x = 0; x < bgW; x++) {
        const idx = y * bgW + x;
        if (filled[idx]) continue;

        let sr = 0;
        let sg = 0;
        let sb = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= bgH) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= bgW || (dx === 0 && dy === 0)) continue;
            const nIdx = ny * bgW + nx;
            if (filled[nIdx]) {
              const weight = dx === 0 || dy === 0 ? 1.4 : 1.0;
              sr += workR[nIdx] * weight;
              sg += workG[nIdx] * weight;
              sb += workB[nIdx] * weight;
              cnt += weight;
            }
          }
        }
        if (cnt > 0) {
          nextR[idx] = sr / cnt;
          nextG[idx] = sg / cnt;
          nextB[idx] = sb / cnt;
          nextFilled[idx] = 1;
        }
      }
    }
    filled.set(nextFilled);
    workR.set(nextR);
    workG.set(nextG);
    workB.set(nextB);
  }

  // Smooth only the inpainted pixels (known == 0)
  for (let s = 0; s < 4; s++) {
    for (let y = 1; y < bgH - 1; y++) {
      for (let x = 1; x < bgW - 1; x++) {
        const idx = y * bgW + x;
        if (known[idx]) continue;
        nextR[idx] = (workR[idx - 1] + workR[idx + 1] + workR[idx - bgW] + workR[idx + bgW]) * 0.25;
        nextG[idx] = (workG[idx - 1] + workG[idx + 1] + workG[idx - bgW] + workG[idx + bgW]) * 0.25;
        nextB[idx] = (workB[idx - 1] + workB[idx + 1] + workB[idx - bgW] + workB[idx + bgW]) * 0.25;
      }
    }
    workR.set(nextR);
    workG.set(nextG);
    workB.set(nextB);
  }

  for (let i = 0; i < bgW * bgH; i++) {
    const p4 = i * 4;
    smallPx[p4] = Math.round(filled[i] ? workR[i] : avgR);
    smallPx[p4 + 1] = Math.round(filled[i] ? workG[i] : avgG);
    smallPx[p4 + 2] = Math.round(filled[i] ? workB[i] : avgB);
    smallPx[p4 + 3] = 255;
  }
  smallCtx.putImageData(smallImg, 0, 0);

  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = w;
  bgCanvas.height = h;
  const bgCtx = bgCanvas.getContext('2d')!;
  bgCtx.drawImage(smallCanvas, 0, 0, w, h);

  const bgImg = bgCtx.getImageData(0, 0, w, h);
  const bgData = bgImg.data;
  for (let y = 0; y < h; y++) {
    const sy = Math.min(bgH - 1, Math.floor((y / h) * bgH));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(bgW - 1, Math.floor((x / w) * bgW));
      const idxSmall = sy * bgW + sx;
      if (known[idxSmall]) {
        const i = y * w + x;
        const p4 = i * 4;
        bgData[p4] = srcData[p4];
        bgData[p4 + 1] = srcData[p4 + 1];
        bgData[p4 + 2] = srcData[p4 + 2];
      }
    }
  }
  bgCtx.putImageData(bgImg, 0, 0);

  return { rgbCanvas, bgCanvas, personMask, width: w, height: h };
}

/**
 * Extracts a cropped real open-mouth & teeth texture canvas from a Nano Banana 3
 * open-mouth portrait image using MediaPipe mouth landmarks.
 */
export function extractRealOralTexture(
  openMouthImg: HTMLImageElement,
  landmarks: LandmarkPoint[],
): HTMLCanvasElement {
  const w = openMouthImg.naturalWidth;
  const h = openMouthImg.naturalHeight;
  const mLeft = landmarks[61];
  const mRight = landmarks[291];
  const mTop = landmarks[13];
  const mBot = landmarks[14];

  const cx = ((mLeft.x + mRight.x) * 0.5) * w;
  const cy = ((mTop.y + mBot.y) * 0.5) * h;
  const mouthW = Math.max(24, Math.hypot((mRight.x - mLeft.x) * w, (mRight.y - mLeft.y) * h));
  const mouthH = mouthW * 0.62;

  const out = document.createElement('canvas');
  out.width = 256;
  out.height = 160;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(
    openMouthImg,
    cx - mouthW * 0.48,
    cy - mouthH * 0.45,
    mouthW * 0.96,
    mouthH * 0.9,
    0,
    0,
    out.width,
    out.height,
  );
  return out;
}

const WARP_ANCHOR_IDS = [
  1, 4, 6, 8, 9, 10, 152,
  33, 133, 159, 145, 263, 362, 386, 374,
  70, 105, 107, 300, 334, 336,
  61, 291, 0, 17, 13, 14,
  50, 280, 123, 352, 234, 454, 172, 397, 58, 288,
];

/**
 * Computes aligned UV coordinates into an alternate view (e.g. Nano Banana 3 Left/Right 3/4 view)
 * for every (u,v) grid vertex using smooth Gaussian RBF landmark correspondence.
 */
export function computeAlignedViewUVs(
  gridCols: number,
  gridRows: number,
  frontLandmarks: LandmarkPoint[],
  targetLandmarks: LandmarkPoint[],
): Float32Array {
  const count = gridCols * gridRows;
  const uvs = new Float32Array(count * 2);

  // Measure face width for RBF kernel radius
  const fL = frontLandmarks[234];
  const fR = frontLandmarks[454];
  const fWidth = Math.max(0.08, Math.hypot(fR.x - fL.x, fR.y - fL.y));
  const sigmaSq = Math.pow(fWidth * 0.32, 2);

  const anchors = WARP_ANCHOR_IDS.map((id) => ({
    fx: frontLandmarks[id].x,
    fy: frontLandmarks[id].y,
    dx: targetLandmarks[id].x - frontLandmarks[id].x,
    dy: targetLandmarks[id].y - frontLandmarks[id].y,
  }));

  for (let r = 0; r < gridRows; r++) {
    const ny = r / (gridRows - 1);
    const uvY = 1 - ny; // Three.js flipY=true
    for (let c = 0; c < gridCols; c++) {
      const nx = c / (gridCols - 1);
      let shiftX = 0;
      let shiftY = 0;
      let wSum = 1e-4;

      for (let a = 0; a < anchors.length; a++) {
        const anc = anchors[a];
        const distSq = (nx - anc.fx) * (nx - anc.fx) + (ny - anc.fy) * (ny - anc.fy);
        const w = Math.exp(-distSq / (2 * sigmaSq));
        shiftX += anc.dx * w;
        shiftY += anc.dy * w;
        wSum += w;
      }

      // Smooth fade at extreme canvas borders so border pixels don't sample outside [0,1]
      const fade =
        smoothstep(0.0, 0.12, nx) *
        smoothstep(1.0, 0.88, nx) *
        smoothstep(0.0, 0.12, ny) *
        smoothstep(1.0, 0.88, ny);

      const tx = clamp(nx + (shiftX / wSum) * fade, 0.001, 0.999);
      const ty = clamp(ny + (shiftY / wSum) * fade, 0.001, 0.999);

      const idx = (r * gridCols + c) * 2;
      uvs[idx] = tx;
      uvs[idx + 1] = 1 - ty;
      void uvY;
    }
  }
  return uvs;
}
