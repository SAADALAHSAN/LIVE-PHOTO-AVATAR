import type { LightingPresetConfig } from '../types/animation';
import type { AvatarPoseState, LandmarkPoint } from '../types/avatar';
import type { FineTuneSettings } from '../types/controls';

// High-density MediaPipe 468 landmarks for smooth, crease-free facial deformation
const FACE_OVAL_IDS = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152,
  148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];

const LEFT_EYE_UPPER = [246, 161, 160, 159, 158, 157, 173];
const LEFT_EYE_LOWER = [7, 163, 144, 145, 153, 154, 155];
const LEFT_EYE_CORNERS = [33, 133];
const LEFT_EYE_HOOD = [247, 30, 29, 27, 28, 56, 190];
const LEFT_EYE_UNDER = [130, 25, 110, 24, 23, 22, 26, 112, 243];

const RIGHT_EYE_UPPER = [466, 388, 387, 386, 385, 384, 398];
const RIGHT_EYE_LOWER = [249, 390, 373, 374, 380, 381, 382];
const RIGHT_EYE_CORNERS = [362, 263];
const RIGHT_EYE_HOOD = [467, 260, 259, 257, 258, 286, 414];
const RIGHT_EYE_UNDER = [359, 255, 339, 254, 253, 252, 256, 341, 463];

const LEFT_BROW = [70, 63, 105, 66, 107, 46, 53, 52, 65, 55];
const RIGHT_BROW = [300, 293, 334, 296, 336, 276, 283, 282, 295, 285];

const NOSE_IDS = [
  168, 6, 197, 195, 5, 4, 1, 2, 98, 327, 49, 279, 129, 358, 115, 344, 220, 440, 19, 94,
];

const UPPER_OUTER_LIP = [185, 40, 39, 37, 0, 267, 269, 270, 409];
const LOWER_OUTER_LIP = [146, 91, 181, 84, 17, 314, 405, 321, 375];

// Exact clockwise inner-lip polygon loop (20 landmarks)
const UPPER_INNER_LIP = [191, 80, 81, 82, 13, 312, 311, 310, 415];
const LOWER_INNER_LIP = [324, 318, 402, 317, 14, 87, 178, 88, 95];
const INNER_LIP_LOOP_IDS = [
  78,
  ...UPPER_INNER_LIP,
  308,
  ...LOWER_INNER_LIP,
];

const CHEEK_FOREHEAD_JAW_IDS = [
  151, 9, 8, 108, 69, 104, 68, 337, 299, 333, 298, 71, 301,
  50, 101, 118, 119, 120, 121, 128, 205, 206, 207, 187, 123, 116, 117, 111, 143, 35, 31, 228, 229,
  230, 231, 232, 233, 212, 214, 216, 192, 213, 147, 177, 215, 138, 135, 169, 170, 140,
  280, 330, 347, 348, 349, 350, 357, 425, 426, 427, 411, 352, 345, 346, 340, 372, 265, 261, 448,
  449, 450, 451, 452, 453, 432, 434, 436, 416, 433, 376, 401, 435, 367, 364, 394, 395, 369,
  164, 165, 167, 92, 186, 57, 43, 106, 182, 83, 18, 313, 406, 335, 273, 287, 410, 322, 391, 393,
  199, 200, 175, 171, 396, 201, 421, 208, 428, 194, 418, 204, 424,
];

interface MeshVertex {
  baseX: number;
  baseY: number;
  baseZ: number;
  landmarkIndex: number;
  headWeight: number;
  bodyWeight: number;
  jawWeight: number;
  cheekLiftWeight: number;
  mouthInterior: number;
  eyelidSide: number;
  faceNormX: number;
  faceNormY: number;
  part:
    | 'anchor'
    | 'halo'
    | 'faceOval'
    | 'jaw'
    | 'leftEyeUpper'
    | 'leftEyeLower'
    | 'leftEyeHood'
    | 'leftEyeUnder'
    | 'leftIris'
    | 'rightEyeUpper'
    | 'rightEyeLower'
    | 'rightEyeHood'
    | 'rightEyeUnder'
    | 'rightIris'
    | 'leftBrow'
    | 'rightBrow'
    | 'nose'
    | 'upperLip'
    | 'lowerLip'
    | 'mouthCornerLeft'
    | 'mouthCornerRight'
    | 'mouthCenter'
    | 'cheekLeft'
    | 'cheekRight'
    | 'forehead';
  subWeight: number;
}

interface Triangle2D {
  a: number;
  b: number;
  c: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function gaussian(dist: number, sigma: number): number {
  const r = dist / Math.max(1e-4, sigma);
  return Math.exp(-0.5 * r * r);
}

function pointInPolygon(px: number, py: number, poly: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function deduplicatePoints(
  pinnedVertices: MeshVertex[],
  otherVertices: MeshVertex[],
  minDist = 0.0042,
): MeshVertex[] {
  const kept: MeshVertex[] = [...pinnedVertices];
  for (const v of otherVertices) {
    let tooClose = false;
    for (const k of kept) {
      const dx = v.baseX - k.baseX;
      const dy = v.baseY - k.baseY;
      if (dx * dx + dy * dy < minDist * minDist) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) {
      kept.push(v);
    }
  }
  return kept;
}

function triangulateBowyerWatson(vertices: MeshVertex[]): Triangle2D[] {
  const n = vertices.length;
  if (n < 3) return [];

  const pts: Array<{ x: number; y: number }> = vertices.map((v) => ({
    x: v.baseX,
    y: v.baseY,
  }));
  pts.push({ x: -10, y: -10 });
  pts.push({ x: 11, y: -10 });
  pts.push({ x: 0.5, y: 12 });

  let triangles: Triangle2D[] = [{ a: n, b: n + 1, c: n + 2 }];

  function inCircumcircle(p: { x: number; y: number }, t: Triangle2D): boolean {
    const ax = pts[t.a].x - p.x;
    const ay = pts[t.a].y - p.y;
    const bx = pts[t.b].x - p.x;
    const by = pts[t.b].y - p.y;
    const cx = pts[t.c].x - p.x;
    const cy = pts[t.c].y - p.y;

    const det =
      (ax * ax + ay * ay) * (bx * cy - cx * by) -
      (bx * bx + by * by) * (ax * cy - cx * ay) +
      (cx * cx + cy * cy) * (ax * by - bx * ay);

    const orient =
      (pts[t.b].x - pts[t.a].x) * (pts[t.c].y - pts[t.a].y) -
      (pts[t.b].y - pts[t.a].y) * (pts[t.c].x - pts[t.a].x);
    return orient > 0 ? det > 1e-12 : det < -1e-12;
  }

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const bad: Triangle2D[] = [];
    const good: Triangle2D[] = [];

    for (const t of triangles) {
      if (inCircumcircle(p, t)) bad.push(t);
      else good.push(t);
    }

    const edgeCount = new Map<string, { u: number; v: number; count: number }>();
    for (const t of bad) {
      const edges: Array<[number, number]> = [
        [t.a, t.b],
        [t.b, t.c],
        [t.c, t.a],
      ];
      for (const [u, v] of edges) {
        const key = u < v ? `${u}_${v}` : `${v}_${u}`;
        const existing = edgeCount.get(key);
        if (existing) existing.count += 1;
        else edgeCount.set(key, { u, v, count: 1 });
      }
    }

    for (const edge of edgeCount.values()) {
      if (edge.count === 1) {
        good.push({ a: edge.u, b: edge.v, c: i });
      }
    }
    triangles = good;
  }

  return triangles.filter((t) => t.a < n && t.b < n && t.c < n);
}

const VERTEX_SHADER = `
  attribute vec2 a_pos;
  attribute vec2 a_uv;
  attribute float a_mouthInterior;
  attribute float a_eyelidSide;
  attribute vec2 a_faceNorm;

  uniform vec2 u_imageScale;
  uniform float u_zoom;

  varying vec2 v_uv;
  varying float v_mouthInterior;
  varying float v_eyelidSide;
  varying vec2 v_faceNorm;

  void main() {
    vec2 centered = (a_pos - 0.5) * 2.0;
    vec2 scaled = centered * u_imageScale * u_zoom;
    gl_Position = vec4(scaled.x, -scaled.y, 0.0, 1.0);
    v_uv = a_uv;
    v_mouthInterior = a_mouthInterior;
    v_eyelidSide = a_eyelidSide;
    v_faceNorm = a_faceNorm;
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;

  uniform sampler2D u_texture;
  uniform float u_mouthOpen;
  uniform float u_blinkLeft;
  uniform float u_blinkRight;
  uniform float u_headYawNorm;
  uniform float u_headPitchNorm;
  uniform float u_brightness;
  uniform float u_contrast;
  uniform float u_saturation;
  uniform float u_warmth;
  uniform float u_vignette;

  varying vec2 v_uv;
  varying float v_mouthInterior;
  varying float v_eyelidSide;
  varying vec2 v_faceNorm;

  void main() {
    vec4 tex = texture2D(u_texture, v_uv);
    vec3 color = tex.rgb;

    // 1. Clean dedicated oral cavity shading (only rendered inside the inner-lip radial fan)
    if (v_mouthInterior > 0.01) {
      float openBlend = clamp(u_mouthOpen * 3.8, 0.0, 1.0);
      // Center of mouth (v_mouthInterior -> 1.0) is deepest shadow; rim (0.72) blends softly from lip inner edge
      float depth = smoothstep(0.66, 1.0, v_mouthInterior);
      vec3 rimShadow = color * vec3(0.45, 0.32, 0.34);
      vec3 deepThroat = vec3(0.055, 0.022, 0.028);
      vec3 cavityColor = mix(rimShadow, deepThroat, 0.45 + 0.55 * depth);
      color = mix(color, cavityColor, openBlend);
    }

    // 2. Subtle natural upper eyelid crease shading when blinking
    if (v_eyelidSide < -0.1 && u_blinkLeft > 0.15) {
      float lidShade = clamp((u_blinkLeft - 0.15) * 0.16 * (-v_eyelidSide), 0.0, 0.16);
      color *= (1.0 - lidShade);
    } else if (v_eyelidSide > 0.1 && u_blinkRight > 0.15) {
      float lidShade = clamp((u_blinkRight - 0.15) * 0.16 * v_eyelidSide, 0.0, 0.16);
      color *= (1.0 - lidShade);
    }

    // 3. Subtle 3D volumetric key-light shift across turned face
    float faceMask = clamp(1.0 - max(abs(v_faceNorm.x), abs(v_faceNorm.y)) * 0.65, 0.0, 1.0);
    if (faceMask > 0.01) {
      float sideLight = -v_faceNorm.x * u_headYawNorm * 0.075 - v_faceNorm.y * u_headPitchNorm * 0.045;
      color *= (1.0 + sideLight * faceMask);
    }

    // 4. Lighting presets
    color *= u_brightness;
    color = (color - 0.5) * u_contrast + 0.5;

    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    color = mix(vec3(luma), color, u_saturation);

    color.r += u_warmth * 0.055;
    color.b -= u_warmth * 0.055;

    if (u_vignette > 0.001) {
      float dist = distance(v_uv, vec2(0.5, 0.5));
      float vig = smoothstep(0.35, 0.92, dist);
      color *= 1.0 - vig * u_vignette;
    }

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), tex.a);
  }
`;

export class PhotoMeshEngine {
  private vertices: MeshVertex[] = [];
  private indices: Uint16Array = new Uint16Array(0);
  private deformedPositions: Float32Array = new Float32Array(0);

  private faceCenterX = 0.5;
  private faceCenterY = 0.5;
  private faceWidth = 0.25;
  private faceHeight = 0.32;
  private leftEyeCenter = { x: 0.42, y: 0.44, height: 0.03 };
  private rightEyeCenter = { x: 0.58, y: 0.44, height: 0.03 };
  private mouthCenter = { x: 0.5, y: 0.65, width: 0.12 };
  private imageWidth = 1;
  private imageHeight = 1;

  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;
  private posBuffer: WebGLBuffer | null = null;
  private uvBuffer: WebGLBuffer | null = null;
  private mouthBuffer: WebGLBuffer | null = null;
  private lidBuffer: WebGLBuffer | null = null;
  private faceNormBuffer: WebGLBuffer | null = null;
  private indexBuffer: WebGLBuffer | null = null;
  private boundCanvas: HTMLCanvasElement | null = null;

  public hasMesh(): boolean {
    return this.vertices.length > 0 && this.indices.length > 0;
  }

  public getMeshStats(): { vertexCount: number; triangleCount: number } {
    return {
      vertexCount: this.vertices.length,
      triangleCount: Math.floor(this.indices.length / 3),
    };
  }

  public getDeformedWireframe(): { positions: Float32Array; indices: Uint16Array } {
    return {
      positions: this.deformedPositions,
      indices: this.indices,
    };
  }

  public buildFromLandmarks(
    image: HTMLImageElement,
    landmarks: LandmarkPoint[],
  ): void {
    this.imageWidth = image.naturalWidth || 1;
    this.imageHeight = image.naturalHeight || 1;

    let minX = 1;
    let maxX = 0;
    let minY = 1;
    let maxY = 0;
    for (const id of FACE_OVAL_IDS) {
      const p = landmarks[id];
      if (!p) continue;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    this.faceCenterX = (minX + maxX) * 0.5;
    this.faceCenterY = (minY + maxY) * 0.5;
    this.faceWidth = Math.max(0.06, maxX - minX);
    this.faceHeight = Math.max(0.08, maxY - minY);

    const leTop = landmarks[159] ?? landmarks[33];
    const leBot = landmarks[145] ?? landmarks[133];
    const leIn = landmarks[133];
    const leOut = landmarks[33];
    this.leftEyeCenter = {
      x: (leIn.x + leOut.x) * 0.5,
      y: (leTop.y + leBot.y) * 0.5,
      height: Math.max(0.008, Math.abs(leBot.y - leTop.y)),
    };

    const reTop = landmarks[386] ?? landmarks[263];
    const reBot = landmarks[374] ?? landmarks[362];
    const reIn = landmarks[362];
    const reOut = landmarks[263];
    this.rightEyeCenter = {
      x: (reIn.x + reOut.x) * 0.5,
      y: (reTop.y + reBot.y) * 0.5,
      height: Math.max(0.008, Math.abs(reBot.y - reTop.y)),
    };

    const mLeft = landmarks[61];
    const mRight = landmarks[291];
    const mTop = landmarks[13];
    const mBot = landmarks[14];
    this.mouthCenter = {
      x: (mLeft.x + mRight.x) * 0.5,
      y: (mTop.y + mBot.y) * 0.5,
      width: Math.max(0.03, Math.hypot(mRight.x - mLeft.x, mRight.y - mLeft.y)),
    };

    const chinY = landmarks[152]?.y ?? this.faceCenterY + this.faceHeight * 0.5;

    const computeContinuousWeights = (
      x: number,
      y: number,
      part: MeshVertex['part'],
      eyelidSide = 0,
      mouthInterior = 0,
    ) => {
      // Smooth continuous TMJ jaw weight across lower face & chin (no jagged jumps at oval boundary)
      let jawWeight = 0;
      if (y > this.mouthCenter.y - this.faceHeight * 0.02) {
        const yNorm = clamp(
          (y - (this.mouthCenter.y - this.faceHeight * 0.02)) / (this.faceHeight * 0.56),
          0,
          1.2,
        );
        const xDist = Math.abs(x - this.faceCenterX) / (this.faceWidth * 0.56);
        const latFalloff = Math.exp(-0.5 * xDist * xDist * 1.9);
        jawWeight = clamp(Math.sin(clamp(yNorm, 0, 1) * Math.PI * 0.65) * latFalloff, 0, 1);
      }
      if (part === 'upperLip' || part === 'nose' || part === 'forehead') jawWeight = 0;
      if (y > chinY + this.faceHeight * 0.06) {
        const below = (y - (chinY + this.faceHeight * 0.06)) / (this.faceHeight * 0.18);
        jawWeight *= Math.max(0, 1 - below);
      }

      // Continuous cheek zygomatic lift weight
      const leftCheekDist = Math.hypot(
        (x - (this.mouthCenter.x - this.faceWidth * 0.24)) / (this.faceWidth * 0.25),
        (y - (this.mouthCenter.y - this.faceHeight * 0.14)) / (this.faceHeight * 0.2),
      );
      const rightCheekDist = Math.hypot(
        (x - (this.mouthCenter.x + this.faceWidth * 0.24)) / (this.faceWidth * 0.25),
        (y - (this.mouthCenter.y - this.faceHeight * 0.14)) / (this.faceHeight * 0.2),
      );
      const cheekLiftWeight = Math.max(gaussian(leftCheekDist, 0.85), gaussian(rightCheekDist, 0.85));

      const faceNormX = clamp((x - this.faceCenterX) / (this.faceWidth * 0.55), -1.5, 1.5);
      const faceNormY = clamp((y - this.faceCenterY) / (this.faceHeight * 0.55), -1.5, 1.5);

      return { jawWeight, cheekLiftWeight, eyelidSide, mouthInterior, faceNormX, faceNormY };
    };

    const makeLandmarkVertex = (
      idx: number,
      part: MeshVertex['part'],
      subWeight = 1,
      mouthInterior = 0,
      eyelidSide = 0,
      overridePos?: { x: number; y: number },
    ): MeshVertex | null => {
      const lm = landmarks[idx];
      if (!lm) return null;
      const bx = clamp(overridePos ? overridePos.x : lm.x, 0.002, 0.998);
      const by = clamp(overridePos ? overridePos.y : lm.y, 0.002, 0.998);
      // Smoothly clamp extreme landmark z values near the face sides so silhouette turns cleanly
      const rawZ = clamp(lm.z ?? 0, -0.09, 0.075);
      const w = computeContinuousWeights(bx, by, part, eyelidSide, mouthInterior);
      return {
        baseX: bx,
        baseY: by,
        baseZ: rawZ,
        landmarkIndex: idx,
        headWeight: 1.0,
        bodyWeight: 0.0,
        mouthInterior: w.mouthInterior,
        jawWeight: w.jawWeight,
        cheekLiftWeight: w.cheekLiftWeight,
        eyelidSide: w.eyelidSide,
        faceNormX: w.faceNormX,
        faceNormY: w.faceNormY,
        part,
        subWeight,
      };
    };

    // 1. Build the 20 pinned INNER_LIP_LOOP vertices with guaranteed non-zero closed-mouth separation
    const pinnedInnerLipVertices: MeshVertex[] = [];
    const innerLipPoly: Array<{ x: number; y: number }> = [];

    for (let i = 0; i < INNER_LIP_LOOP_IDS.length; i++) {
      const id = INNER_LIP_LOOP_IDS[i];
      const lm = landmarks[id];
      if (!lm) continue;

      let part: MeshVertex['part'] = 'upperLip';
      let subWeight = 1;
      let px = lm.x;
      let py = lm.y;

      if (id === 78) {
        part = 'mouthCornerLeft';
        subWeight = 0.85;
      } else if (id === 308) {
        part = 'mouthCornerRight';
        subWeight = 0.85;
      } else {
        const upIdx = UPPER_INNER_LIP.indexOf(id);
        if (upIdx >= 0) {
          part = 'upperLip';
          subWeight = Math.sin(((upIdx + 1) / (UPPER_INNER_LIP.length + 1)) * Math.PI);
          // Ensure upper inner lip stays cleanly above mouthCenter.y on tightly closed portraits
          py = Math.min(py, this.mouthCenter.y - 0.0011 * subWeight);
        } else {
          const lowIdx = LOWER_INNER_LIP.indexOf(id);
          part = 'lowerLip';
          subWeight = Math.sin(((lowIdx + 1) / (LOWER_INNER_LIP.length + 1)) * Math.PI);
          py = Math.max(py, this.mouthCenter.y + 0.0011 * subWeight);
        }
      }

      const v = makeLandmarkVertex(id, part, subWeight, 0.0, 0, { x: px, y: py });
      if (v) {
        pinnedInnerLipVertices.push(v);
        innerLipPoly.push({ x: v.baseX, y: v.baseY });
      }
    }

    // 2. Build all other facial, halo, and border vertices
    const otherVertices: MeshVertex[] = [];
    const pushLm = (
      idx: number,
      part: MeshVertex['part'],
      subWeight = 1,
      eyelidSide = 0,
    ) => {
      const v = makeLandmarkVertex(idx, part, subWeight, 0, eyelidSide);
      if (v) otherVertices.push(v);
    };

    LEFT_EYE_CORNERS.forEach((id) => pushLm(id, 'faceOval', 1));
    LEFT_EYE_UPPER.forEach((id, i) => {
      const sw = Math.sin(((i + 1) / (LEFT_EYE_UPPER.length + 1)) * Math.PI);
      pushLm(id, 'leftEyeUpper', sw, -sw);
    });
    LEFT_EYE_LOWER.forEach((id, i) => {
      const sw = Math.sin(((i + 1) / (LEFT_EYE_LOWER.length + 1)) * Math.PI);
      pushLm(id, 'leftEyeLower', sw, 0);
    });
    LEFT_EYE_HOOD.forEach((id, i) => {
      const sw = Math.sin(((i + 1) / (LEFT_EYE_HOOD.length + 1)) * Math.PI);
      pushLm(id, 'leftEyeHood', sw, -sw * 0.75);
    });
    LEFT_EYE_UNDER.forEach((id, i) => {
      const sw = Math.sin(((i + 1) / (LEFT_EYE_UNDER.length + 1)) * Math.PI);
      pushLm(id, 'leftEyeUnder', sw, 0);
    });

    RIGHT_EYE_CORNERS.forEach((id) => pushLm(id, 'faceOval', 1));
    RIGHT_EYE_UPPER.forEach((id, i) => {
      const sw = Math.sin(((i + 1) / (RIGHT_EYE_UPPER.length + 1)) * Math.PI);
      pushLm(id, 'rightEyeUpper', sw, sw);
    });
    RIGHT_EYE_LOWER.forEach((id, i) => {
      const sw = Math.sin(((i + 1) / (RIGHT_EYE_LOWER.length + 1)) * Math.PI);
      pushLm(id, 'rightEyeLower', sw, 0);
    });
    RIGHT_EYE_HOOD.forEach((id, i) => {
      const sw = Math.sin(((i + 1) / (RIGHT_EYE_HOOD.length + 1)) * Math.PI);
      pushLm(id, 'rightEyeHood', sw, sw * 0.75);
    });
    RIGHT_EYE_UNDER.forEach((id, i) => {
      const sw = Math.sin(((i + 1) / (RIGHT_EYE_UNDER.length + 1)) * Math.PI);
      pushLm(id, 'rightEyeUnder', sw, 0);
    });

    if (landmarks.length >= 478) {
      pushLm(468, 'leftIris', 1);
      pushLm(473, 'rightIris', 1);
    }

    LEFT_BROW.forEach((id, i) => pushLm(id, 'leftBrow', i / Math.max(1, LEFT_BROW.length - 1)));
    RIGHT_BROW.forEach((id, i) => pushLm(id, 'rightBrow', i / Math.max(1, RIGHT_BROW.length - 1)));

    pushLm(61, 'mouthCornerLeft', 1);
    pushLm(291, 'mouthCornerRight', 1);
    UPPER_OUTER_LIP.forEach((id, i) =>
      pushLm(id, 'upperLip', Math.sin(((i + 1) / (UPPER_OUTER_LIP.length + 1)) * Math.PI)),
    );
    LOWER_OUTER_LIP.forEach((id, i) =>
      pushLm(id, 'lowerLip', Math.sin(((i + 1) / (LOWER_OUTER_LIP.length + 1)) * Math.PI)),
    );

    NOSE_IDS.forEach((id) => pushLm(id, 'nose', 1));

    CHEEK_FOREHEAD_JAW_IDS.forEach((id) => {
      const lm = landmarks[id];
      if (!lm) return;
      const isLeft = lm.x < this.faceCenterX;
      const isForehead = lm.y < this.leftEyeCenter.y;
      const isChin = lm.y > this.mouthCenter.y + this.faceHeight * 0.08;
      const part: MeshVertex['part'] = isForehead
        ? 'forehead'
        : isChin
          ? 'jaw'
          : isLeft
            ? 'cheekLeft'
            : 'cheekRight';
      pushLm(id, part, 0.75);
    });

    FACE_OVAL_IDS.forEach((id) => {
      const lm = landmarks[id];
      if (!lm) return;
      const isJaw = lm.y > this.mouthCenter.y - this.faceHeight * 0.02;
      pushLm(id, isJaw ? 'jaw' : 'faceOval', isJaw ? 0.8 : 1);
    });

    // Smooth radial halo rings matching nearest face-oval z depth for notch-free head turn silhouette
    const haloRings = [
      { scaleX: 1.18, scaleY: 1.16, headWeight: 0.90, bodyWeight: 0.05 },
      { scaleX: 1.48, scaleY: 1.44, headWeight: 0.64, bodyWeight: 0.24 },
      { scaleX: 1.94, scaleY: 1.88, headWeight: 0.28, bodyWeight: 0.48 },
      { scaleX: 2.62, scaleY: 2.44, headWeight: 0.06, bodyWeight: 0.24 },
    ];
    const ringSteps = 28;
    for (const ring of haloRings) {
      for (let i = 0; i < ringSteps; i++) {
        const angle = (i / ringSteps) * Math.PI * 2;
        const hx = this.faceCenterX + Math.cos(angle) * (this.faceWidth * 0.5) * ring.scaleX;
        const hy = this.faceCenterY + Math.sin(angle) * (this.faceHeight * 0.5) * ring.scaleY;
        if (hx <= 0.025 || hx >= 0.975 || hy <= 0.025 || hy >= 0.975) continue;
        const sinA = Math.sin(angle);
        const isLower = sinA > 0.15;
        const isTopHair = sinA < -0.25;
        // Blend z smoothly toward background depth (0.045)
        const smoothZ = 0.045 * (1 - ring.headWeight) + 0.025 * ring.headWeight;
        otherVertices.push({
          baseX: hx,
          baseY: hy,
          baseZ: smoothZ,
          landmarkIndex: -1,
          headWeight: isTopHair ? Math.min(0.93, ring.headWeight * 1.05) : ring.headWeight,
          bodyWeight: isLower ? ring.bodyWeight : ring.bodyWeight * 0.16,
          mouthInterior: 0,
          jawWeight: 0,
          cheekLiftWeight: 0,
          eyelidSide: 0,
          faceNormX: 1.5,
          faceNormY: 1.5,
          part: 'halo',
          subWeight: 1,
        });
      }
    }

    const edgeSteps = 8;
    for (let i = 0; i <= edgeSteps; i++) {
      const t = i / edgeSteps;
      const borderCoords: Array<[number, number]> = [
        [t, 0],
        [t, 1],
        [0, t],
        [1, t],
      ];
      for (const [bx, by] of borderCoords) {
        otherVertices.push({
          baseX: bx,
          baseY: by,
          baseZ: 0.05,
          landmarkIndex: -1,
          headWeight: 0,
          bodyWeight: 0,
          mouthInterior: 0,
          jawWeight: 0,
          cheekLiftWeight: 0,
          eyelidSide: 0,
          faceNormX: 2.0,
          faceNormY: 2.0,
          part: 'anchor',
          subWeight: 0,
        });
      }
    }

    // 3. Deduplicate non-lip vertices while keeping all 20 pinned inner-lip loop vertices intact
    const outerMeshVertices = deduplicatePoints(pinnedInnerLipVertices, otherVertices, 0.0042);

    // 4. Triangulate outer mesh and REMOVE any triangle whose centroid sits inside the inner-lip polygon
    const rawTriangles = triangulateBowyerWatson(outerMeshVertices);
    const filteredIndices: number[] = [];

    for (const t of rawTriangles) {
      const va = outerMeshVertices[t.a];
      const vb = outerMeshVertices[t.b];
      const vc = outerMeshVertices[t.c];

      // Skip triangles formed strictly between inner-lip vertices (they bridge the mouth gap!)
      const allOnInnerLip =
        t.a < pinnedInnerLipVertices.length &&
        t.b < pinnedInnerLipVertices.length &&
        t.c < pinnedInnerLipVertices.length;
      if (allOnInnerLip) continue;

      const cx = (va.baseX + vb.baseX + vc.baseX) / 3;
      const cy = (va.baseY + vb.baseY + vc.baseY) / 3;
      if (innerLipPoly.length >= 3 && pointInPolygon(cx, cy, innerLipPoly)) {
        continue;
      }

      filteredIndices.push(t.a, t.b, t.c);
    }

    // 5. Append dedicated oral-cavity radial fan (20 rim vertices + 1 center vertex)
    // These vertices share identical positions/deformation with pinnedInnerLipVertices,
    // but carry mouthInterior > 0 so ONLY the cavity fan gets oral shadow shading!
    const cavityStartIdx = outerMeshVertices.length;
    const cavityRimVertices: MeshVertex[] = pinnedInnerLipVertices.map((v) => ({
      ...v,
      mouthInterior: 0.72,
    }));

    const cavityCenterVertex: MeshVertex = {
      baseX: clamp(this.mouthCenter.x, 0.01, 0.99),
      baseY: clamp(this.mouthCenter.y, 0.01, 0.99),
      baseZ: clamp((landmarks[13]?.z ?? 0) + 0.025, -0.05, 0.07),
      landmarkIndex: -1,
      headWeight: 1.0,
      bodyWeight: 0,
      mouthInterior: 1.0,
      jawWeight: 0.36,
      cheekLiftWeight: 0,
      eyelidSide: 0,
      faceNormX: 0,
      faceNormY: clamp((this.mouthCenter.y - this.faceCenterY) / (this.faceHeight * 0.55), -1, 1),
      part: 'mouthCenter',
      subWeight: 1.0,
    };

    const allVertices = [...outerMeshVertices, ...cavityRimVertices, cavityCenterVertex];
    const centerIdx = allVertices.length - 1;
    const loopLen = cavityRimVertices.length;

    for (let i = 0; i < loopLen; i++) {
      const v0 = cavityStartIdx + i;
      const v1 = cavityStartIdx + ((i + 1) % loopLen);
      filteredIndices.push(v0, v1, centerIdx);
    }

    this.vertices = allVertices;
    this.indices = new Uint16Array(filteredIndices);
    this.deformedPositions = new Float32Array(this.vertices.length * 2);

    for (let i = 0; i < this.vertices.length; i++) {
      this.deformedPositions[i * 2] = this.vertices[i].baseX;
      this.deformedPositions[i * 2 + 1] = this.vertices[i].baseY;
    }

    if (this.gl) {
      this.uploadTextureAndStaticBuffers(image);
    }
  }

  public bindCanvas(canvas: HTMLCanvasElement, image: HTMLImageElement | null): boolean {
    if (this.boundCanvas === canvas && this.gl && this.program) {
      if (image) {
        this.uploadTextureAndStaticBuffers(image);
      }
      return true;
    }

    const gl = canvas.getContext('webgl', {
      preserveDrawingBuffer: true,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return false;

    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return false;

    const program = gl.createProgram();
    if (!program) return false;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;

    this.gl = gl;
    this.program = program;
    this.boundCanvas = canvas;
    this.posBuffer = gl.createBuffer();
    this.uvBuffer = gl.createBuffer();
    this.mouthBuffer = gl.createBuffer();
    this.lidBuffer = gl.createBuffer();
    this.faceNormBuffer = gl.createBuffer();
    this.indexBuffer = gl.createBuffer();
    this.texture = gl.createTexture();

    if (image && this.hasMesh()) {
      this.uploadTextureAndStaticBuffers(image);
    }
    return true;
  }

  private compileShader(
    gl: WebGLRenderingContext,
    type: number,
    src: string,
  ): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  public uploadTextureAndStaticBuffers(image: HTMLImageElement): void {
    const gl = this.gl;
    if (
      !gl ||
      !this.texture ||
      !this.uvBuffer ||
      !this.mouthBuffer ||
      !this.lidBuffer ||
      !this.faceNormBuffer ||
      !this.indexBuffer
    ) {
      return;
    }

    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);

    if (!this.hasMesh()) return;

    const uvs = new Float32Array(this.vertices.length * 2);
    const mouthWeights = new Float32Array(this.vertices.length);
    const lidSides = new Float32Array(this.vertices.length);
    const faceNorms = new Float32Array(this.vertices.length * 2);

    for (let i = 0; i < this.vertices.length; i++) {
      const v = this.vertices[i];
      uvs[i * 2] = v.baseX;
      uvs[i * 2 + 1] = v.baseY;
      mouthWeights[i] = v.mouthInterior;
      lidSides[i] = v.eyelidSide;
      faceNorms[i * 2] = v.faceNormX;
      faceNorms[i * 2 + 1] = v.faceNormY;
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.mouthBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mouthWeights, gl.STATIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.lidBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, lidSides, gl.STATIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.faceNormBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, faceNorms, gl.STATIC_DRAW);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.indices, gl.STATIC_DRAW);
  }

  public updateDeformation(
    pose: AvatarPoseState,
    bodyFollow: number,
    fineTune: FineTuneSettings,
  ): void {
    if (!this.hasMesh()) return;

    const aspect = this.imageWidth / this.imageHeight;
    const deform = fineTune.deformIntensity;
    const eyeScale = fineTune.eyeMovementIntensity;
    const mouthOpenScale = fineTune.mouthOpeningIntensity;
    const mouthWidthScale = fineTune.mouthWidth;

    const yawRad = (pose.headYaw * fineTune.headRotationSensitivity * Math.PI) / 180;
    const pitchRad = (pose.headPitch * fineTune.headRotationSensitivity * Math.PI) / 180;
    const rollRad = (pose.headRoll * fineTune.headRotationSensitivity * Math.PI) / 180;

    const cosY = Math.cos(yawRad);
    const sinY = Math.sin(yawRad);
    const cosP = Math.cos(pitchRad);
    const sinP = Math.sin(pitchRad);
    const cosR = Math.cos(rollRad);
    const sinR = Math.sin(rollRad);

    const pivotX = this.faceCenterX;
    const pivotY = this.faceCenterY;
    const faceScale = fineTune.faceScale;

    const eyeSpanL = this.leftEyeCenter.height * 1.12;
    const eyeSpanR = this.rightEyeCenter.height * 1.12;
    const mouthSpan = this.mouthCenter.width * 0.44;

    const blinkL = clamp(1 - pose.eyeOpenLeft, -0.45, 0.93);
    const blinkR = clamp(1 - pose.eyeOpenRight, -0.45, 0.93);

    const mOpen = clamp(pose.mouthOpen * mouthOpenScale, 0, 1.35);
    const mSmile = clamp(pose.mouthSmile * deform, -1, 1);
    const mWidth = clamp(pose.mouthWidth * mouthWidthScale, 0.65, 1.45);
    const duchenneSquint = clamp(pose.cheekSquint + Math.max(0, mSmile) * 0.3, 0, 1);

    for (let i = 0; i < this.vertices.length; i++) {
      const v = this.vertices[i];
      if (v.part === 'anchor') {
        this.deformedPositions[i * 2] = v.baseX;
        this.deformedPositions[i * 2 + 1] = v.baseY;
        continue;
      }

      let x = v.baseX;
      let y = v.baseY;
      let zOffset = 0;

      // 1. Continuous cheek lift & TMJ jaw drop
      if (v.cheekLiftWeight > 0.01 && Math.abs(mSmile) > 0.01) {
        const lift = mSmile * 0.014 * deform * v.cheekLiftWeight;
        y -= lift;
        const sideDir = x < this.mouthCenter.x ? -1 : 1;
        x += sideDir * Math.max(0, mSmile) * 0.005 * deform * v.cheekLiftWeight;
      }

      if (v.jawWeight > 0.01 && mOpen > 0.01) {
        const jawDrop = mOpen * mouthSpan * 0.52 * v.jawWeight;
        y += jawDrop;
        zOffset += mOpen * 0.012 * v.jawWeight;
      }

      // 2. Local feature deformations
      switch (v.part) {
        case 'leftEyeUpper': {
          if (blinkL >= 0) y += blinkL * eyeSpanL * 0.86 * v.subWeight;
          else y += blinkL * eyeSpanL * 0.52 * v.subWeight * eyeScale;
          break;
        }
        case 'leftEyeHood': {
          if (blinkL >= 0) y += blinkL * eyeSpanL * 0.34 * v.subWeight;
          else y += blinkL * eyeSpanL * 0.25 * v.subWeight * eyeScale;
          break;
        }
        case 'leftEyeLower': {
          if (blinkL >= 0) y -= blinkL * eyeSpanL * 0.22 * v.subWeight;
          else y -= blinkL * eyeSpanL * 0.15 * v.subWeight * eyeScale;
          y -= duchenneSquint * eyeSpanL * 0.2 * v.subWeight;
          break;
        }
        case 'leftEyeUnder': {
          y -= duchenneSquint * eyeSpanL * 0.16 * v.subWeight;
          break;
        }
        case 'rightEyeUpper': {
          if (blinkR >= 0) y += blinkR * eyeSpanR * 0.86 * v.subWeight;
          else y += blinkR * eyeSpanR * 0.52 * v.subWeight * eyeScale;
          break;
        }
        case 'rightEyeHood': {
          if (blinkR >= 0) y += blinkR * eyeSpanR * 0.34 * v.subWeight;
          else y += blinkR * eyeSpanR * 0.25 * v.subWeight * eyeScale;
          break;
        }
        case 'rightEyeLower': {
          if (blinkR >= 0) y -= blinkR * eyeSpanR * 0.22 * v.subWeight;
          else y -= blinkR * eyeSpanR * 0.15 * v.subWeight * eyeScale;
          y -= duchenneSquint * eyeSpanR * 0.2 * v.subWeight;
          break;
        }
        case 'rightEyeUnder': {
          y -= duchenneSquint * eyeSpanR * 0.16 * v.subWeight;
          break;
        }
        case 'leftIris':
        case 'rightIris': {
          x += pose.gazeX * 0.0068 * eyeScale;
          y += pose.gazeY * 0.0048 * eyeScale;
          break;
        }
        case 'leftBrow': {
          const innerPull = pose.browFurrow * 0.013 * deform * v.subWeight;
          const raise = pose.browRaiseLeft * 0.017 * deform;
          x += innerPull;
          y -= raise;
          y += pose.browFurrow * 0.009 * deform * v.subWeight;
          break;
        }
        case 'rightBrow': {
          const innerPull = pose.browFurrow * 0.013 * deform * v.subWeight;
          const raise = pose.browRaiseRight * 0.017 * deform;
          x -= innerPull;
          y -= raise;
          y += pose.browFurrow * 0.009 * deform * v.subWeight;
          break;
        }
        case 'upperLip': {
          y -= mOpen * mouthSpan * 0.18 * v.subWeight;
          y -= mSmile * 0.004 * v.subWeight;
          x = this.mouthCenter.x + (x - this.mouthCenter.x) * (1 + (mWidth - 1) * 0.65);
          break;
        }
        case 'lowerLip': {
          y += mOpen * mouthSpan * 0.32 * v.subWeight;
          y -= mSmile * 0.002 * v.subWeight;
          x = this.mouthCenter.x + (x - this.mouthCenter.x) * (1 + (mWidth - 1) * 0.65);
          break;
        }
        case 'mouthCenter': {
          y += mOpen * mouthSpan * 0.18;
          break;
        }
        case 'mouthCornerLeft': {
          x = this.mouthCenter.x + (x - this.mouthCenter.x) * mWidth;
          x -= mSmile * 0.012 * v.subWeight;
          y -= mSmile * 0.014 * v.subWeight;
          y += mOpen * mouthSpan * 0.08 * v.subWeight;
          break;
        }
        case 'mouthCornerRight': {
          x = this.mouthCenter.x + (x - this.mouthCenter.x) * mWidth;
          x += mSmile * 0.012 * v.subWeight;
          y -= mSmile * 0.014 * v.subWeight;
          y += mOpen * mouthSpan * 0.08 * v.subWeight;
          break;
        }
        case 'nose': {
          if (v.baseY > this.faceCenterY && Math.abs(v.baseX - this.faceCenterX) > 0.015) {
            const side = v.baseX < this.faceCenterX ? -1 : 1;
            x += side * (Math.max(0, mSmile) * 0.003 + mOpen * 0.002) * deform;
          }
          break;
        }
        default:
          break;
      }

      // 3. Pseudo-3D Head Rotation around face pivot
      const dx = (x - pivotX) * aspect * faceScale;
      const dy = (y - pivotY) * faceScale;
      const dz = (v.baseZ + zOffset - 0.01) * this.faceWidth * 1.15;

      const x1 = dx * cosY + dz * sinY;
      const z1 = -dx * sinY + dz * cosY;

      const y2 = dy * cosP - z1 * sinP;
      const z2 = dy * sinP + z1 * cosP;

      const x3 = x1 * cosR - y2 * sinR;
      const y3 = x1 * sinR + y2 * cosR;

      const persp = 1 / (1 - clamp(z2 * 0.72, -0.22, 0.22));
      const rotX = pivotX + (x3 * persp) / aspect;
      const rotY = pivotY + y3 * persp;

      const headTx = pose.headX + fineTune.facePosX;
      const headTy = pose.headY + fineTune.facePosY;
      const neckLateralShift = (headTx * 0.62 + sinY * 0.018) * bodyFollow;
      const neckVerticalShift = headTy * 0.5 * bodyFollow;

      const hw = v.headWeight;
      const bw = v.bodyWeight;

      const finalX = v.baseX + (rotX + headTx - v.baseX) * hw + neckLateralShift * bw;
      const finalY = v.baseY + (rotY + headTy - v.baseY) * hw + neckVerticalShift * bw;

      this.deformedPositions[i * 2] = clamp(finalX, 0.0, 1.0);
      this.deformedPositions[i * 2 + 1] = clamp(finalY, 0.0, 1.0);
    }
  }

  public render(
    canvas: HTMLCanvasElement,
    zoom: number,
    lighting: LightingPresetConfig,
    pose: AvatarPoseState,
    showMeshOverlay: boolean,
  ): void {
    const gl = this.gl;
    if (!gl || !this.program || !this.hasMesh() || !this.texture) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const displayW = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const displayH = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== displayW || canvas.height !== displayH) {
      canvas.width = displayW;
      canvas.height = displayH;
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.027, 0.059, 0.106, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(this.program);

    const imgAspect = this.imageWidth / this.imageHeight;
    const viewAspect = canvas.width / canvas.height;
    let scaleX = 1;
    let scaleY = 1;
    if (imgAspect > viewAspect) {
      scaleX = 1;
      scaleY = viewAspect / imgAspect;
    } else {
      scaleX = imgAspect / viewAspect;
      scaleY = 1;
    }

    gl.uniform2f(gl.getUniformLocation(this.program, 'u_imageScale'), scaleX, scaleY);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_zoom'), zoom);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_mouthOpen'), pose.mouthOpen);
    gl.uniform1f(
      gl.getUniformLocation(this.program, 'u_blinkLeft'),
      clamp(1 - pose.eyeOpenLeft, 0, 1),
    );
    gl.uniform1f(
      gl.getUniformLocation(this.program, 'u_blinkRight'),
      clamp(1 - pose.eyeOpenRight, 0, 1),
    );
    gl.uniform1f(
      gl.getUniformLocation(this.program, 'u_headYawNorm'),
      clamp(pose.headYaw / 30, -1, 1),
    );
    gl.uniform1f(
      gl.getUniformLocation(this.program, 'u_headPitchNorm'),
      clamp(pose.headPitch / 25, -1, 1),
    );
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_brightness'), lighting.brightness);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_contrast'), lighting.contrast);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_saturation'), lighting.saturation);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_warmth'), lighting.warmth);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_vignette'), lighting.vignette);

    const posLoc = gl.getAttribLocation(this.program, 'a_pos');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.deformedPositions, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uvLoc = gl.getAttribLocation(this.program, 'a_uv');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuffer);
    gl.enableVertexAttribArray(uvLoc);
    gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 0, 0);

    const mouthAttrLoc = gl.getAttribLocation(this.program, 'a_mouthInterior');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mouthBuffer);
    gl.enableVertexAttribArray(mouthAttrLoc);
    gl.vertexAttribPointer(mouthAttrLoc, 1, gl.FLOAT, false, 0, 0);

    const lidAttrLoc = gl.getAttribLocation(this.program, 'a_eyelidSide');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lidBuffer);
    gl.enableVertexAttribArray(lidAttrLoc);
    gl.vertexAttribPointer(lidAttrLoc, 1, gl.FLOAT, false, 0, 0);

    const normAttrLoc = gl.getAttribLocation(this.program, 'a_faceNorm');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.faceNormBuffer);
    gl.enableVertexAttribArray(normAttrLoc);
    gl.vertexAttribPointer(normAttrLoc, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform1i(gl.getUniformLocation(this.program, 'u_texture'), 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    gl.drawElements(gl.TRIANGLES, this.indices.length, gl.UNSIGNED_SHORT, 0);

    void showMeshOverlay;
  }

  public dispose(): void {
    const gl = this.gl;
    if (gl) {
      if (this.posBuffer) gl.deleteBuffer(this.posBuffer);
      if (this.uvBuffer) gl.deleteBuffer(this.uvBuffer);
      if (this.mouthBuffer) gl.deleteBuffer(this.mouthBuffer);
      if (this.lidBuffer) gl.deleteBuffer(this.lidBuffer);
      if (this.faceNormBuffer) gl.deleteBuffer(this.faceNormBuffer);
      if (this.indexBuffer) gl.deleteBuffer(this.indexBuffer);
      if (this.texture) gl.deleteTexture(this.texture);
      if (this.program) gl.deleteProgram(this.program);
    }
    this.gl = null;
    this.program = null;
    this.boundCanvas = null;
  }
}
