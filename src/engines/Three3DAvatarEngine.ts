import * as THREE from 'three';
import {
  computeAlignedViewUVs,
  extractRealOralTexture,
  type Prepared3DPortrait,
} from '../services/portrait3DService';
import type { LightingPresetConfig } from '../types/animation';
import type { AvatarPoseState, LandmarkPoint } from '../types/avatar';
import type { FineTuneSettings } from '../types/controls';
import type { NanoBananaMultiViewRig } from '../types/nanoBanana';

const GRID_COLS = 104;
const GRID_ROWS = 128;

const FACE_OVAL_IDS = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152,
  148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];

const DEPTH_SAMPLE_IDS = [
  1, 2, 4, 5, 6, 8, 9, 10, 13, 14, 17, 0, 152, 175, 199,
  33, 133, 159, 145, 263, 362, 386, 374,
  70, 105, 107, 300, 334, 336,
  61, 291, 50, 280, 123, 352, 234, 454, 172, 397, 136, 365, 58, 288,
  21, 251, 54, 284, 103, 332, 118, 347, 205, 425,
];

const INNER_LIP_LOOP_IDS = [
  78, 191, 80, 81, 82, 13, 312, 311, 310, 415,
  308, 324, 318, 402, 317, 14, 87, 178, 88, 95,
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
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

const HEAD_VERT_SHADER = `
  attribute float a_mouthMask;
  attribute float a_eyelidSide;
  attribute float a_layerAlpha;
  attribute vec2 a_uvLeft;
  attribute vec2 a_uvRight;

  varying vec2 v_uv;
  varying vec2 v_uvLeft;
  varying vec2 v_uvRight;
  varying vec3 v_normal;
  varying float v_mouthMask;
  varying float v_eyelidSide;
  varying float v_layerAlpha;

  void main() {
    v_uv = uv;
    v_uvLeft = a_uvLeft;
    v_uvRight = a_uvRight;
    v_normal = normalize(normalMatrix * normal);
    v_mouthMask = a_mouthMask;
    v_eyelidSide = a_eyelidSide;
    v_layerAlpha = a_layerAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HEAD_FRAG_SHADER = `
  precision mediump float;

  uniform sampler2D u_rgbTexture;
  uniform sampler2D u_maskTexture;
  uniform sampler2D u_leftTexture;
  uniform sampler2D u_rightTexture;
  uniform float u_hasLeftView;
  uniform float u_hasRightView;
  uniform float u_leftWeight;
  uniform float u_rightWeight;
  uniform float u_mouthOpen;
  uniform float u_blinkLeft;
  uniform float u_blinkRight;
  uniform float u_brightness;
  uniform float u_contrast;
  uniform float u_saturation;
  uniform float u_warmth;
  uniform float u_vignette;

  varying vec2 v_uv;
  varying vec2 v_uvLeft;
  varying vec2 v_uvRight;
  varying vec3 v_normal;
  varying float v_mouthMask;
  varying float v_eyelidSide;
  varying float v_layerAlpha;

  void main() {
    vec3 color = texture2D(u_rgbTexture, v_uv).rgb;

    // Multi-view pose blending when Nano Banana 3 Left/Right 3/4 views are active
    if (u_hasLeftView > 0.5 && u_leftWeight > 0.01) {
      vec3 leftCol = texture2D(u_leftTexture, v_uvLeft).rgb;
      color = mix(color, leftCol, clamp(u_leftWeight, 0.0, 0.92));
    }
    if (u_hasRightView > 0.5 && u_rightWeight > 0.01) {
      vec3 rightCol = texture2D(u_rightTexture, v_uvRight).rgb;
      color = mix(color, rightCol, clamp(u_rightWeight, 0.0, 0.92));
    }

    float personAlpha = texture2D(u_maskTexture, v_uv).r;
    float alpha = personAlpha * v_layerAlpha;

    // Curved inner-lip cutout over the recessed 3D oral cavity & teeth mesh
    if (v_mouthMask > 0.01 && u_mouthOpen > 0.025) {
      float openAmt = clamp((u_mouthOpen - 0.025) * 4.2, 0.0, 1.0);
      float cut = smoothstep(0.08, 0.55, v_mouthMask) * openAmt;
      alpha *= (1.0 - cut);
    }

    if (alpha < 0.02) discard;

    // Subtle 3D volumetric directional lighting
    vec3 keyDir = normalize(vec3(0.24, 0.28, 0.93));
    float ndl = clamp(dot(normalize(v_normal), keyDir), 0.30, 1.0);
    color *= (0.94 + ndl * 0.07);

    // Subtle upper eyelid fold shadow when blinking
    if (v_eyelidSide < -0.05 && u_blinkLeft > 0.12) {
      color *= 1.0 - clamp((u_blinkLeft - 0.12) * 0.20 * (-v_eyelidSide), 0.0, 0.20);
    } else if (v_eyelidSide > 0.05 && u_blinkRight > 0.12) {
      color *= 1.0 - clamp((u_blinkRight - 0.12) * 0.20 * v_eyelidSide, 0.0, 0.20);
    }

    // Studio lighting
    color *= u_brightness;
    color = (color - 0.5) * u_contrast + 0.5;
    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    color = mix(vec3(luma), color, u_saturation);
    color.r += u_warmth * 0.055;
    color.b -= u_warmth * 0.055;

    if (u_vignette > 0.001) {
      float dist = distance(v_uv, vec2(0.5, 0.5));
      color *= 1.0 - smoothstep(0.35, 0.92, dist) * u_vignette;
    }

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), alpha);
  }
`;

const TORSO_VERT_SHADER = `
  attribute float a_layerAlpha;
  varying vec2 v_uv;
  varying float v_layerAlpha;

  void main() {
    v_uv = uv;
    v_layerAlpha = a_layerAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TORSO_FRAG_SHADER = `
  precision mediump float;

  uniform sampler2D u_rgbTexture;
  uniform sampler2D u_maskTexture;
  uniform float u_brightness;
  uniform float u_contrast;
  uniform float u_saturation;
  uniform float u_warmth;
  uniform float u_vignette;

  varying vec2 v_uv;
  varying float v_layerAlpha;

  void main() {
    float alpha = texture2D(u_maskTexture, v_uv).r * v_layerAlpha;
    if (alpha < 0.02) discard;

    vec3 color = texture2D(u_rgbTexture, v_uv).rgb;
    color *= u_brightness;
    color = (color - 0.5) * u_contrast + 0.5;
    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    color = mix(vec3(luma), color, u_saturation);
    color.r += u_warmth * 0.055;
    color.b -= u_warmth * 0.055;

    if (u_vignette > 0.001) {
      float dist = distance(v_uv, vec2(0.5, 0.5));
      color *= 1.0 - smoothstep(0.35, 0.92, dist) * u_vignette;
    }

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), alpha);
  }
`;

const BG_VERT_SHADER = `
  varying vec2 v_uv;
  void main() {
    v_uv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BG_FRAG_SHADER = `
  precision mediump float;

  uniform sampler2D u_bgTexture;
  uniform float u_brightness;
  uniform float u_contrast;
  uniform float u_saturation;
  uniform float u_warmth;
  uniform float u_vignette;

  varying vec2 v_uv;

  void main() {
    vec3 color = texture2D(u_bgTexture, v_uv).rgb;
    color *= u_brightness;
    color = (color - 0.5) * u_contrast + 0.5;
    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    color = mix(vec3(luma), color, u_saturation);
    color.r += u_warmth * 0.055;
    color.b -= u_warmth * 0.055;
    if (u_vignette > 0.001) {
      float dist = distance(v_uv, vec2(0.5, 0.5));
      color *= 1.0 - smoothstep(0.35, 0.92, dist) * u_vignette;
    }
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;

const ORAL_VERT_SHADER = `
  varying vec2 v_uv;
  void main() {
    v_uv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ORAL_FRAG_SHADER = `
  precision mediump float;
  uniform sampler2D u_oralTexture;
  uniform float u_hasOralTexture;
  uniform float u_mouthOpen;
  uniform float u_brightness;
  varying vec2 v_uv;

  void main() {
    if (u_hasOralTexture > 0.5) {
      vec3 realMouth = texture2D(u_oralTexture, v_uv).rgb * u_brightness;
      // Soft upper lip inner shadow
      realMouth *= mix(0.65, 1.0, smoothstep(0.95, 0.55, v_uv.y));
      gl_FragColor = vec4(clamp(realMouth, 0.0, 1.0), 1.0);
      return;
    }

    float horizCenter = 1.0 - abs(v_uv.x - 0.5) * 2.0;
    vec3 throat = vec3(0.08, 0.028, 0.035);
    vec3 tongueHint = vec3(0.32, 0.14, 0.15);

    // Upper teeth extend cleanly all the way up behind the upper lip (no black bar above teeth!)
    float toothWave = abs(sin((v_uv.x - 0.5) * 24.0));
    float toothEdgeDrop = 0.42 + 0.05 * smoothstep(0.0, 0.6, horizCenter) - 0.03 * (1.0 - toothWave);
    float teethBandY = smoothstep(toothEdgeDrop - 0.06, toothEdgeDrop + 0.04, v_uv.y);
    float teethBandX = smoothstep(0.06, 0.22, v_uv.x) * smoothstep(0.94, 0.78, v_uv.x);
    float teethMask = teethBandY * teethBandX * smoothstep(0.03, 0.16, u_mouthOpen);

    float interToothShade = 0.87 + 0.13 * pow(toothWave, 0.45);
    float sideFalloff = mix(0.76, 1.0, smoothstep(0.0, 0.7, horizCenter));
    vec3 teethColor = vec3(0.93, 0.90, 0.86) * interToothShade * sideFalloff * u_brightness;
    teethColor *= mix(0.76, 1.0, smoothstep(0.98, 0.65, v_uv.y));

    // Subtle lower teeth tip & tongue hint when mouth opens wider
    float lowerTeethY = smoothstep(0.02, 0.12, v_uv.y) * smoothstep(0.24, 0.14, v_uv.y);
    float lowerTeethMask = lowerTeethY * teethBandX * smoothstep(0.28, 0.65, u_mouthOpen);
    float tongueMask = smoothstep(0.34, 0.12, v_uv.y) * smoothstep(0.15, 0.65, horizCenter) * smoothstep(0.18, 0.55, u_mouthOpen);

    vec3 color = mix(throat, tongueHint, tongueMask * 0.72);
    color = mix(color, teethColor * 0.82, lowerTeethMask * 0.65);
    color = mix(color, teethColor, teethMask * 0.96);

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;

export class Three3DAvatarEngine {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private boundCanvas: HTMLCanvasElement | null = null;

  private bgMesh: THREE.Mesh | null = null;
  private bgMaterial: THREE.ShaderMaterial | null = null;

  // Separated Torso Layer (grounded shoulders/collar) + Head/Upper-Neck Layer
  private torsoMesh: THREE.Mesh | null = null;
  private torsoGeometry: THREE.BufferGeometry | null = null;
  private torsoMaterial: THREE.ShaderMaterial | null = null;

  private headMesh: THREE.Mesh | null = null;
  private headWireMesh: THREE.Mesh | null = null;
  private headGeometry: THREE.BufferGeometry | null = null;
  private headMaterial: THREE.ShaderMaterial | null = null;

  private oralMesh: THREE.Mesh | null = null;
  private oralMaterial: THREE.ShaderMaterial | null = null;

  private rgbTexture: THREE.CanvasTexture | null = null;
  private maskTexture: THREE.DataTexture | null = null;
  private bgTexture: THREE.CanvasTexture | null = null;

  // Multi-view textures from Nano Banana 3
  private leftTexture: THREE.Texture | null = null;
  private rightTexture: THREE.Texture | null = null;
  private oralTexture: THREE.CanvasTexture | null = null;
  private hasLeftView = false;
  private hasRightView = false;
  private hasOralTexture = false;

  private vertexCount = GRID_COLS * GRID_ROWS;
  private restX = new Float32Array(this.vertexCount);
  private restY = new Float32Array(this.vertexCount);
  private restZ = new Float32Array(this.vertexCount);
  private landmarkBaseZ = new Float32Array(this.vertexCount);

  private headPosArr = new Float32Array(this.vertexCount * 3);
  private headNormArr = new Float32Array(this.vertexCount * 3);
  private torsoPosArr = new Float32Array(this.vertexCount * 3);

  private torsoFollowW = new Float32Array(this.vertexCount);
  private edgePinW = new Float32Array(this.vertexCount);
  private jawW = new Float32Array(this.vertexCount);
  private cheekLiftW = new Float32Array(this.vertexCount);
  private nostrilW = new Float32Array(this.vertexCount);
  private eyeUpperLW = new Float32Array(this.vertexCount);
  private eyeLowerLW = new Float32Array(this.vertexCount);
  private eyeUpperRW = new Float32Array(this.vertexCount);
  private eyeLowerRW = new Float32Array(this.vertexCount);
  private irisLW = new Float32Array(this.vertexCount);
  private irisRW = new Float32Array(this.vertexCount);
  private browRaiseLW = new Float32Array(this.vertexCount);
  private browRaiseRW = new Float32Array(this.vertexCount);
  private browFurrowW = new Float32Array(this.vertexCount);
  private upperLipW = new Float32Array(this.vertexCount);
  private lowerLipW = new Float32Array(this.vertexCount);
  private mouthCornerLW = new Float32Array(this.vertexCount);
  private mouthCornerRW = new Float32Array(this.vertexCount);

  private frontLandmarks: LandmarkPoint[] = [];
  private imageAspect = 1;
  private skullPivot = new THREE.Vector3(0, 0, -0.1);
  private mouthWorld = new THREE.Vector3(0, -0.2, 0.1);
  private mouthSpanWorld = 0.18;
  private eyeHeightL = 0.04;
  private eyeHeightR = 0.04;
  private worldFaceW = 0.5;
  private ready = false;

  public hasMesh(): boolean {
    return this.ready;
  }

  public getMeshStats(): { vertexCount: number; triangleCount: number } {
    return {
      vertexCount: this.vertexCount,
      triangleCount: (GRID_COLS - 1) * (GRID_ROWS - 1) * 2,
    };
  }

  public buildFromPortrait(
    portrait: Prepared3DPortrait,
    landmarks: LandmarkPoint[],
  ): void {
    this.frontLandmarks = landmarks;
    this.imageAspect = portrait.width / portrait.height;
    const aspect = this.imageAspect;

    const toWorldX = (nx: number) => (nx - 0.5) * 2 * aspect;
    const toWorldY = (ny: number) => (0.5 - ny) * 2;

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

    const fCx = (minX + maxX) * 0.5;
    const fCy = (minY + maxY) * 0.5;
    const fW = Math.max(0.08, maxX - minX);
    const fH = Math.max(0.1, maxY - minY);
    this.worldFaceW = fW * 2 * aspect;
    const worldFaceW = this.worldFaceW;

    this.skullPivot.set(toWorldX(fCx), toWorldY(fCy + fH * 0.08), -worldFaceW * 0.42);

    const leTop = landmarks[159];
    const leBot = landmarks[145];
    const leIn = landmarks[133];
    const leOut = landmarks[33];
    const leCx = (leIn.x + leOut.x) * 0.5;
    const leCy = (leTop.y + leBot.y) * 0.5;
    const leW = Math.max(0.02, Math.abs(leIn.x - leOut.x));
    this.eyeHeightL = Math.max(0.015, Math.abs(leBot.y - leTop.y) * 2);

    const reTop = landmarks[386];
    const reBot = landmarks[374];
    const reIn = landmarks[362];
    const reOut = landmarks[263];
    const reCx = (reIn.x + reOut.x) * 0.5;
    const reCy = (reTop.y + reBot.y) * 0.5;
    const reW = Math.max(0.02, Math.abs(reOut.x - reIn.x));
    this.eyeHeightR = Math.max(0.015, Math.abs(reBot.y - reTop.y) * 2);

    const mLeft = landmarks[61];
    const mRight = landmarks[291];
    const mTop = landmarks[13];
    const mBot = landmarks[14];
    const mCx = (mLeft.x + mRight.x) * 0.5;
    const mCy = (mTop.y + mBot.y) * 0.5;
    const mW = Math.max(0.03, Math.hypot(mRight.x - mLeft.x, mRight.y - mLeft.y));
    this.mouthSpanWorld = mW * 2 * aspect;

    const depthSamples = DEPTH_SAMPLE_IDS.map((id) => {
      const lm = landmarks[id];
      return {
        x: lm.x,
        y: lm.y,
        z: clamp(-lm.z * worldFaceW * 2.15, -0.18, 0.34),
      };
    });

    const noseZ = depthSamples[0]?.z ?? 0.26;
    const mouthZ = clamp(-(mTop.z ?? -0.04) * worldFaceW * 1.85, 0.03, 0.25);
    this.mouthWorld.set(toWorldX(mCx), toWorldY(mCy), mouthZ);

    const innerLipPoly = INNER_LIP_LOOP_IDS.map((id) => {
      const lm = landmarks[id];
      return { x: lm.x, y: lm.y };
    });

    const chinY = landmarks[152]?.y ?? fCy + fH * 0.5;
    const browLY = landmarks[105]?.y ?? leCy - fH * 0.1;
    const browRY = landmarks[334]?.y ?? reCy - fH * 0.1;
    const browLX = landmarks[105]?.x ?? leCx;
    const browRX = landmarks[334]?.x ?? reCx;
    const glabellaX = landmarks[9]?.x ?? fCx;
    const glabellaY = landmarks[9]?.y ?? (browLY + browRY) * 0.5;

    const mouthMaskAttr = new Float32Array(this.vertexCount);
    const eyelidSideAttr = new Float32Array(this.vertexCount);
    const headLayerAlphaAttr = new Float32Array(this.vertexCount);
    const torsoLayerAlphaAttr = new Float32Array(this.vertexCount);
    const uvDefault = new Float32Array(this.vertexCount * 2);

    const sigmaSq = Math.pow(fW * 0.22, 2);

    for (let r = 0; r < GRID_ROWS; r++) {
      const ny = r / (GRID_ROWS - 1);
      for (let c = 0; c < GRID_COLS; c++) {
        const nx = c / (GRID_COLS - 1);
        const idx = r * GRID_COLS + c;

        this.restX[idx] = toWorldX(nx);
        this.restY[idx] = toWorldY(ny);

        uvDefault[idx * 2] = nx;
        uvDefault[idx * 2 + 1] = 1 - ny;

        const ellipR = Math.hypot((nx - fCx) / (fW * 0.58), (ny - fCy) / (fH * 0.56));
        const faceBlend = 1 - smoothstep(0.75, 1.35, ellipR);

        let zNum = 0;
        let zDen = 1e-5;
        for (let s = 0; s < depthSamples.length; s++) {
          const sp = depthSamples[s];
          const dx = (nx - sp.x) * aspect;
          const dy = ny - sp.y;
          const w = Math.exp(-(dx * dx + dy * dy) / (2 * sigmaSq));
          zNum += sp.z * w;
          zDen += w;
        }
        const faceSurfaceZ = zNum / zDen;

        const skullRx = fW * 0.86;
        const skullRy = fH * 0.85;
        const skullCy = fCy - fH * 0.14;
        const skullD = Math.hypot((nx - fCx) / skullRx, (ny - skullCy) / skullRy);
        const skullDomeZ =
          skullD < 1.0
            ? Math.sqrt(Math.max(0, 1 - skullD * skullD)) * worldFaceW * 0.34 - worldFaceW * 0.14
            : -worldFaceW * 0.14;

        const torsoYFactor = smoothstep(chinY + fH * 0.05, chinY + fH * 0.75, ny);
        const torsoX = Math.abs(nx - fCx) / (fW * 1.45);
        const torsoCylinderZ =
          (Math.max(0, 1 - torsoX * torsoX) * 0.12 - 0.09) * worldFaceW * 1.4;

        let wz = faceSurfaceZ * faceBlend + skullDomeZ * (1 - faceBlend);
        wz = wz * (1 - torsoYFactor) + torsoCylinderZ * torsoYFactor;
        this.landmarkBaseZ[idx] = clamp(wz, -0.22, noseZ + 0.05);
        this.restZ[idx] = this.landmarkBaseZ[idx];

        // Unified Head -> Neck Twist -> Grounded Torso blend (no duplicate neck or ghost shoulder!)
        // Head (face, hair, ears above jawline) = 1.0 rigid 3D rotation
        // Neck (chinY .. collarY) = smooth anatomical neck twist down to gentle bodyFollow at shoulders
        const neckTwist = 1 - smoothstep(chinY - fH * 0.04, chinY + fH * 0.44, ny);
        const sideTaper = 1 - smoothstep(fW * 0.72, fW * 1.25, Math.abs(nx - fCx));
        const aboveJaw = 1 - smoothstep(chinY - fH * 0.14, chinY + fH * 0.04, ny);
        const headRig = clamp(Math.max(aboveJaw * sideTaper, neckTwist * sideTaper), 0, 1);

        headLayerAlphaAttr[idx] = 1.0; // Unified single foreground person mesh
        torsoLayerAlphaAttr[idx] = 0.0; // Disable separate duplicate torso mesh

        const borderPinX = smoothstep(0.0, 0.1, nx) * smoothstep(1.0, 0.9, nx);
        const borderPinY = smoothstep(1.0, 0.88, ny);
        const borderPin = borderPinX * borderPinY;
        this.edgePinW[idx] = borderPin;
        this.torsoFollowW[idx] = headRig * borderPin;

        // Eye fields
        const leDx = (nx - leCx) / (leW * 0.68);
        const leUpDy = (ny - leTop.y) / (leW * 0.42);
        const leLoDy = (ny - leBot.y) / (leW * 0.38);
        const leHoriz = Math.exp(-0.5 * leDx * leDx);
        this.eyeUpperLW[idx] = leHoriz * Math.exp(-0.5 * leUpDy * leUpDy);
        this.eyeLowerLW[idx] = leHoriz * Math.exp(-0.5 * leLoDy * leLoDy);
        const leIrisD = Math.hypot((nx - leCx) / (leW * 0.28), (ny - leCy) / (leW * 0.24));
        this.irisLW[idx] = 1 - smoothstep(0.55, 1.0, leIrisD);

        const reDx = (nx - reCx) / (reW * 0.68);
        const reUpDy = (ny - reTop.y) / (reW * 0.42);
        const reLoDy = (ny - reBot.y) / (reW * 0.38);
        const reHoriz = Math.exp(-0.5 * reDx * reDx);
        this.eyeUpperRW[idx] = reHoriz * Math.exp(-0.5 * reUpDy * reUpDy);
        this.eyeLowerRW[idx] = reHoriz * Math.exp(-0.5 * reLoDy * reLoDy);
        const reIrisD = Math.hypot((nx - reCx) / (reW * 0.28), (ny - reCy) / (reW * 0.24));
        this.irisRW[idx] = 1 - smoothstep(0.55, 1.0, reIrisD);

        eyelidSideAttr[idx] =
          this.eyeUpperRW[idx] * (ny < reCy + leW * 0.15 ? 1 : 0) -
          this.eyeUpperLW[idx] * (ny < leCy + leW * 0.15 ? 1 : 0);

        const blD = Math.hypot((nx - browLX) / (leW * 0.95), (ny - browLY) / (fH * 0.1));
        const brD = Math.hypot((nx - browRX) / (reW * 0.95), (ny - browRY) / (fH * 0.1));
        const glabD = Math.hypot((nx - glabellaX) / (fW * 0.18), (ny - glabellaY) / (fH * 0.11));
        this.browRaiseLW[idx] = Math.exp(-0.5 * blD * blD);
        this.browRaiseRW[idx] = Math.exp(-0.5 * brD * brD);
        this.browFurrowW[idx] = Math.exp(-0.5 * glabD * glabD);

        const mUpD = Math.hypot((nx - mCx) / (mW * 0.56), (ny - mTop.y) / (fH * 0.085));
        const mLoD = Math.hypot((nx - mCx) / (mW * 0.56), (ny - mBot.y) / (fH * 0.095));
        const mcLD = Math.hypot((nx - mLeft.x) / (mW * 0.34), (ny - mLeft.y) / (fH * 0.1));
        const mcRD = Math.hypot((nx - mRight.x) / (mW * 0.34), (ny - mRight.y) / (fH * 0.1));
        this.upperLipW[idx] = Math.exp(-0.5 * mUpD * mUpD);
        this.lowerLipW[idx] = Math.exp(-0.5 * mLoD * mLoD);
        this.mouthCornerLW[idx] = Math.exp(-0.5 * mcLD * mcLD);
        this.mouthCornerRW[idx] = Math.exp(-0.5 * mcRD * mcRD);

        if (ny > mCy - fH * 0.015) {
          const yNorm = clamp((ny - (mCy - fH * 0.015)) / (fH * 0.56), 0, 1.15);
          const xDist = Math.abs(nx - fCx) / (fW * 0.52);
          const lat = Math.exp(-0.5 * xDist * xDist * 2.0);
          let jw = Math.sin(clamp(yNorm, 0, 1) * Math.PI * 0.65) * lat;
          if (ny > chinY + fH * 0.05) {
            jw *= Math.max(0, 1 - (ny - (chinY + fH * 0.05)) / (fH * 0.18));
          }
          jw *= 1 - this.upperLipW[idx] * 0.9;
          this.jawW[idx] = clamp(jw, 0, 1);
        } else {
          this.jawW[idx] = 0;
        }

        const ckLD = Math.hypot(
          (nx - (mCx - fW * 0.24)) / (fW * 0.23),
          (ny - (mCy - fH * 0.13)) / (fH * 0.17),
        );
        const ckRD = Math.hypot(
          (nx - (mCx + fW * 0.24)) / (fW * 0.23),
          (ny - (mCy - fH * 0.13)) / (fH * 0.17),
        );
        this.cheekLiftW[idx] = Math.max(
          Math.exp(-0.5 * ckLD * ckLD),
          Math.exp(-0.5 * ckRD * ckRD),
        );

        const noseWingLD = Math.hypot(
          (nx - (fCx - fW * 0.1)) / (fW * 0.08),
          (ny - (mCy - fH * 0.15)) / (fH * 0.08),
        );
        const noseWingRD = Math.hypot(
          (nx - (fCx + fW * 0.1)) / (fW * 0.08),
          (ny - (mCy - fH * 0.15)) / (fH * 0.08),
        );
        this.nostrilW[idx] = Math.max(
          Math.exp(-0.5 * noseWingLD * noseWingLD),
          Math.exp(-0.5 * noseWingRD * noseWingRD),
        );

        // Curved elliptical inner-lip cutout mask (wider at center, tapering cleanly to corners)
        const insideMouth = pointInPolygon(nx, ny, innerLipPoly);
        let minEdgeDist = 1;
        for (let i = 0; i < innerLipPoly.length; i++) {
          const p0 = innerLipPoly[i];
          const p1 = innerLipPoly[(i + 1) % innerLipPoly.length];
          const d = pointToSegmentDist(nx, ny, p0.x, p0.y, p1.x, p1.y);
          if (d < minEdgeDist) minEdgeDist = d;
        }
        const horizRatio = clamp(Math.abs(nx - mCx) / (mW * 0.44), 0, 1);
        const archTaper = Math.sqrt(Math.max(0, 1 - horizRatio * horizRatio));
        const slitWidth = mW * 0.11 * archTaper;
        if (insideMouth) {
          mouthMaskAttr[idx] = 1.0;
        } else if (horizRatio < 0.98 && Math.abs(ny - mCy) < slitWidth && minEdgeDist < slitWidth) {
          mouthMaskAttr[idx] = 1 - smoothstep(0, slitWidth, minEdgeDist);
        } else {
          mouthMaskAttr[idx] = 0.0;
        }
      }
    }

    const indices: number[] = [];
    for (let r = 0; r < GRID_ROWS - 1; r++) {
      for (let c = 0; c < GRID_COLS - 1; c++) {
        const a = r * GRID_COLS + c;
        const b = a + 1;
        const d = (r + 1) * GRID_COLS + c;
        const e = d + 1;
        indices.push(a, d, b);
        indices.push(b, d, e);
      }
    }

    for (let i = 0; i < this.vertexCount; i++) {
      this.headPosArr[i * 3] = this.restX[i];
      this.headPosArr[i * 3 + 1] = this.restY[i];
      this.headPosArr[i * 3 + 2] = this.restZ[i];
      this.headNormArr[i * 3 + 2] = 1;

      this.torsoPosArr[i * 3] = this.restX[i];
      this.torsoPosArr[i * 3 + 1] = this.restY[i];
      this.torsoPosArr[i * 3 + 2] = this.restZ[i] - 0.03; // Tucked slightly behind head neck
    }

    // Head Geometry
    this.headGeometry?.dispose();
    const hGeom = new THREE.BufferGeometry();
    hGeom.setAttribute('position', new THREE.BufferAttribute(this.headPosArr, 3));
    hGeom.setAttribute('normal', new THREE.BufferAttribute(this.headNormArr, 3));
    hGeom.setAttribute('uv', new THREE.BufferAttribute(uvDefault, 2));
    hGeom.setAttribute('a_uvLeft', new THREE.BufferAttribute(new Float32Array(uvDefault), 2));
    hGeom.setAttribute('a_uvRight', new THREE.BufferAttribute(new Float32Array(uvDefault), 2));
    hGeom.setAttribute('a_mouthMask', new THREE.BufferAttribute(mouthMaskAttr, 1));
    hGeom.setAttribute('a_eyelidSide', new THREE.BufferAttribute(eyelidSideAttr, 1));
    hGeom.setAttribute('a_layerAlpha', new THREE.BufferAttribute(headLayerAlphaAttr, 1));
    hGeom.setIndex(indices);
    this.headGeometry = hGeom;

    // Torso Geometry
    this.torsoGeometry?.dispose();
    const tGeom = new THREE.BufferGeometry();
    tGeom.setAttribute('position', new THREE.BufferAttribute(this.torsoPosArr, 3));
    tGeom.setAttribute('uv', new THREE.BufferAttribute(uvDefault, 2));
    tGeom.setAttribute('a_layerAlpha', new THREE.BufferAttribute(torsoLayerAlphaAttr, 1));
    tGeom.setIndex(indices);
    this.torsoGeometry = tGeom;

    this.rgbTexture?.dispose();
    this.rgbTexture = new THREE.CanvasTexture(portrait.rgbCanvas);
    this.rgbTexture.minFilter = THREE.LinearFilter;
    this.rgbTexture.magFilter = THREE.LinearFilter;

    const mw = portrait.width;
    const mh = portrait.height;
    const maskRgba = new Uint8Array(mw * mh * 4);
    for (let y = 0; y < mh; y++) {
      const srcRow = (mh - 1 - y) * mw;
      const dstRow = y * mw;
      for (let x = 0; x < mw; x++) {
        const val = Math.round(clamp(portrait.personMask[srcRow + x], 0, 1) * 255);
        const p4 = (dstRow + x) * 4;
        maskRgba[p4] = val;
        maskRgba[p4 + 1] = val;
        maskRgba[p4 + 2] = val;
        maskRgba[p4 + 3] = 255;
      }
    }
    this.maskTexture?.dispose();
    this.maskTexture = new THREE.DataTexture(maskRgba, mw, mh, THREE.RGBAFormat);
    this.maskTexture.minFilter = THREE.LinearFilter;
    this.maskTexture.magFilter = THREE.LinearFilter;
    this.maskTexture.needsUpdate = true;

    this.bgTexture?.dispose();
    this.bgTexture = new THREE.CanvasTexture(portrait.bgCanvas);
    this.bgTexture.minFilter = THREE.LinearFilter;
    this.bgTexture.magFilter = THREE.LinearFilter;

    this.clearMultiViewRig();
    this.ready = true;
    this.syncSceneObjects();
  }

  public applyNanoBananaRig(rig: NanoBananaMultiViewRig | null): void {
    if (!rig) {
      this.clearMultiViewRig();
      return;
    }

    // 1. Align Left 3/4 View
    if (rig.leftViewImage && rig.leftLandmarks && this.frontLandmarks.length >= 468 && this.headGeometry) {
      this.leftTexture?.dispose();
      this.leftTexture = new THREE.Texture(rig.leftViewImage);
      this.leftTexture.minFilter = THREE.LinearFilter;
      this.leftTexture.magFilter = THREE.LinearFilter;
      this.leftTexture.needsUpdate = true;

      const uvsL = computeAlignedViewUVs(GRID_COLS, GRID_ROWS, this.frontLandmarks, rig.leftLandmarks);
      this.headGeometry.setAttribute('a_uvLeft', new THREE.BufferAttribute(uvsL, 2));
      this.hasLeftView = true;
    }

    // 2. Align Right 3/4 View
    if (rig.rightViewImage && rig.rightLandmarks && this.frontLandmarks.length >= 468 && this.headGeometry) {
      this.rightTexture?.dispose();
      this.rightTexture = new THREE.Texture(rig.rightViewImage);
      this.rightTexture.minFilter = THREE.LinearFilter;
      this.rightTexture.magFilter = THREE.LinearFilter;
      this.rightTexture.needsUpdate = true;

      const uvsR = computeAlignedViewUVs(GRID_COLS, GRID_ROWS, this.frontLandmarks, rig.rightLandmarks);
      this.headGeometry.setAttribute('a_uvRight', new THREE.BufferAttribute(uvsR, 2));
      this.hasRightView = true;
    }

    // 3. Extract Real Open Mouth & Teeth Texture
    if (rig.openMouthImage && rig.openMouthLandmarks) {
      const oralCanvas = extractRealOralTexture(rig.openMouthImage, rig.openMouthLandmarks);
      this.oralTexture?.dispose();
      this.oralTexture = new THREE.CanvasTexture(oralCanvas);
      this.oralTexture.minFilter = THREE.LinearFilter;
      this.oralTexture.magFilter = THREE.LinearFilter;
      this.hasOralTexture = true;
    }

    // 4. Fuse Dense Nano Banana 3 Depth Map with Landmark Depth
    if (rig.depthMapCanvas) {
      const dw = rig.depthMapCanvas.width;
      const dh = rig.depthMapCanvas.height;
      const dCtx = rig.depthMapCanvas.getContext('2d');
      if (dCtx) {
        const dData = dCtx.getImageData(0, 0, dw, dh).data;
        const depthScale = this.worldFaceW * 0.55;
        for (let r = 0; r < GRID_ROWS; r++) {
          const py = Math.min(dh - 1, Math.round((r / (GRID_ROWS - 1)) * (dh - 1)));
          for (let c = 0; c < GRID_COLS; c++) {
            const px = Math.min(dw - 1, Math.round((c / (GRID_COLS - 1)) * (dw - 1)));
            const idx = r * GRID_COLS + c;
            const luma = dData[(py * dw + px) * 4] / 255;
            const nbDepth = (luma - 0.45) * depthScale;
            this.restZ[idx] = clamp(nbDepth * 0.68 + this.landmarkBaseZ[idx] * 0.32, -0.24, 0.30);
          }
        }
      }
    }

    this.syncShaderRigUniforms();
  }

  public clearMultiViewRig(): void {
    this.leftTexture?.dispose();
    this.leftTexture = null;
    this.rightTexture?.dispose();
    this.rightTexture = null;
    this.oralTexture?.dispose();
    this.oralTexture = null;
    this.hasLeftView = false;
    this.hasRightView = false;
    this.hasOralTexture = false;
    this.restZ.set(this.landmarkBaseZ);
    this.syncShaderRigUniforms();
  }

  private syncShaderRigUniforms(): void {
    if (this.headMaterial) {
      this.headMaterial.uniforms.u_hasLeftView.value = this.hasLeftView ? 1.0 : 0.0;
      this.headMaterial.uniforms.u_hasRightView.value = this.hasRightView ? 1.0 : 0.0;
      if (this.leftTexture) this.headMaterial.uniforms.u_leftTexture.value = this.leftTexture;
      if (this.rightTexture) this.headMaterial.uniforms.u_rightTexture.value = this.rightTexture;
    }
    if (this.oralMaterial) {
      this.oralMaterial.uniforms.u_hasOralTexture.value = this.hasOralTexture ? 1.0 : 0.0;
      if (this.oralTexture) this.oralMaterial.uniforms.u_oralTexture.value = this.oralTexture;
    }
  }

  public bindCanvas(canvas: HTMLCanvasElement): boolean {
    if (this.boundCanvas === canvas && this.renderer) {
      return true;
    }

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xedf1f6);

    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 25);
    camera.position.set(0, 0, 4.4);

    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.boundCanvas = canvas;

    if (this.ready) {
      this.syncSceneObjects();
    }
    return true;
  }

  private syncSceneObjects(): void {
    const scene = this.scene;
    if (
      !scene ||
      !this.headGeometry ||
      !this.torsoGeometry ||
      !this.rgbTexture ||
      !this.maskTexture ||
      !this.bgTexture
    ) {
      return;
    }

    if (this.bgMesh) scene.remove(this.bgMesh);
    if (this.torsoMesh) scene.remove(this.torsoMesh);
    if (this.oralMesh) scene.remove(this.oralMesh);
    if (this.headMesh) scene.remove(this.headMesh);
    if (this.headWireMesh) scene.remove(this.headWireMesh);

    const aspect = this.imageAspect;

    // 1. Static Background Plane (renderOrder = 0)
    const bgZ = -0.35;
    const bgGeom = new THREE.PlaneGeometry(2 * aspect, 2);
    this.bgMaterial = new THREE.ShaderMaterial({
      vertexShader: BG_VERT_SHADER,
      fragmentShader: BG_FRAG_SHADER,
      uniforms: {
        u_bgTexture: { value: this.bgTexture },
        u_brightness: { value: 1.0 },
        u_contrast: { value: 1.0 },
        u_saturation: { value: 1.0 },
        u_warmth: { value: 0.0 },
        u_vignette: { value: 0.0 },
      },
      depthWrite: true,
    });
    this.bgMesh = new THREE.Mesh(bgGeom, this.bgMaterial);
    this.bgMesh.position.set(0, 0, bgZ);
    this.bgMesh.renderOrder = 0;
    scene.add(this.bgMesh);

    // 2. Grounded Torso/Shoulders Layer (renderOrder = 1)
    this.torsoMaterial = new THREE.ShaderMaterial({
      vertexShader: TORSO_VERT_SHADER,
      fragmentShader: TORSO_FRAG_SHADER,
      uniforms: {
        u_rgbTexture: { value: this.rgbTexture },
        u_maskTexture: { value: this.maskTexture },
        u_brightness: { value: 1.0 },
        u_contrast: { value: 1.0 },
        u_saturation: { value: 1.0 },
        u_warmth: { value: 0.0 },
        u_vignette: { value: 0.0 },
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    this.torsoMesh = new THREE.Mesh(this.torsoGeometry, this.torsoMaterial);
    this.torsoMesh.renderOrder = 1;
    scene.add(this.torsoMesh);

    // 3. Recessed Oral Cavity & Real/Shaded Teeth Plane (renderOrder = 2)
    const mw = this.mouthSpanWorld;
    const oralGeom = new THREE.PlaneGeometry(mw * 0.94, mw * 0.58);
    this.oralMaterial = new THREE.ShaderMaterial({
      vertexShader: ORAL_VERT_SHADER,
      fragmentShader: ORAL_FRAG_SHADER,
      uniforms: {
        u_oralTexture: { value: this.oralTexture ?? this.rgbTexture },
        u_hasOralTexture: { value: this.hasOralTexture ? 1.0 : 0.0 },
        u_mouthOpen: { value: 0.0 },
        u_brightness: { value: 1.0 },
      },
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.oralMesh = new THREE.Mesh(oralGeom, this.oralMaterial);
    this.oralMesh.renderOrder = 2;
    scene.add(this.oralMesh);

    // 4. Independent 3D Head & Neck Layer (renderOrder = 3 — turns cleanly over Torso!)
    this.headMaterial = new THREE.ShaderMaterial({
      vertexShader: HEAD_VERT_SHADER,
      fragmentShader: HEAD_FRAG_SHADER,
      uniforms: {
        u_rgbTexture: { value: this.rgbTexture },
        u_maskTexture: { value: this.maskTexture },
        u_leftTexture: { value: this.leftTexture ?? this.rgbTexture },
        u_rightTexture: { value: this.rightTexture ?? this.rgbTexture },
        u_hasLeftView: { value: this.hasLeftView ? 1.0 : 0.0 },
        u_hasRightView: { value: this.hasRightView ? 1.0 : 0.0 },
        u_leftWeight: { value: 0.0 },
        u_rightWeight: { value: 0.0 },
        u_mouthOpen: { value: 0.0 },
        u_blinkLeft: { value: 0.0 },
        u_blinkRight: { value: 0.0 },
        u_brightness: { value: 1.0 },
        u_contrast: { value: 1.0 },
        u_saturation: { value: 1.0 },
        u_warmth: { value: 0.0 },
        u_vignette: { value: 0.0 },
      },
      transparent: true,
      depthTest: true,
      depthWrite: true,
    });
    this.headMesh = new THREE.Mesh(this.headGeometry, this.headMaterial);
    this.headMesh.renderOrder = 3;
    scene.add(this.headMesh);

    // 5. Optional Live 3D Wireframe Inspection Mesh
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x25b9ce,
      wireframe: true,
      transparent: true,
      opacity: 0.25,
    });
    this.headWireMesh = new THREE.Mesh(this.headGeometry, wireMat);
    this.headWireMesh.visible = false;
    this.headWireMesh.position.z = 0.002;
    this.headWireMesh.renderOrder = 4;
    scene.add(this.headWireMesh);
  }

  public updateDeformation(
    pose: AvatarPoseState,
    bodyFollow: number,
    fineTune: FineTuneSettings,
  ): void {
    if (!this.ready || !this.headGeometry || !this.torsoGeometry) return;

    const aspect = this.imageAspect;
    const deform = fineTune.deformIntensity;
    const eyeScale = fineTune.eyeMovementIntensity;
    const mouthOpenScale = fineTune.mouthOpeningIntensity;
    const mouthWidthScale = fineTune.mouthWidth;

    const yawRad = (pose.headYaw * fineTune.headRotationSensitivity * Math.PI) / 180;
    const pitchRad = (pose.headPitch * fineTune.headRotationSensitivity * Math.PI) / 180;
    const rollRad = (pose.headRoll * fineTune.headRotationSensitivity * Math.PI) / 180;

    const euler = new THREE.Euler(pitchRad, yawRad, -rollRad, 'YXZ');
    const qHead = new THREE.Quaternion().setFromEuler(euler);
    const matHead = new THREE.Matrix4().makeRotationFromQuaternion(qHead);
    const e = matHead.elements;

    const qTorso = new THREE.Quaternion().slerpQuaternions(
      new THREE.Quaternion(),
      qHead,
      clamp(bodyFollow * 0.18, 0, 0.22),
    );
    const matTorso = new THREE.Matrix4().makeRotationFromQuaternion(qTorso);
    const et = matTorso.elements;

    const pivX = this.skullPivot.x;
    const pivY = this.skullPivot.y;
    const pivZ = this.skullPivot.z;

    const headTx = (pose.headX + fineTune.facePosX) * 2 * aspect;
    const headTy = -(pose.headY + fineTune.facePosY) * 2;
    const faceScale = fineTune.faceScale;

    const blinkL = clamp(1 - pose.eyeOpenLeft, -0.45, 0.96);
    const blinkR = clamp(1 - pose.eyeOpenRight, -0.45, 0.96);
    const mOpen = clamp(pose.mouthOpen * mouthOpenScale, 0, 1.35);
    const mSmile = clamp(pose.mouthSmile * deform, -1, 1);
    const mWidth = clamp(pose.mouthWidth * mouthWidthScale, 0.65, 1.45);
    const duchenneSquint = clamp(pose.cheekSquint + Math.max(0, mSmile) * 0.32, 0, 1);

    const eyeDropL = this.eyeHeightL * 0.95;
    const eyeDropR = this.eyeHeightR * 0.95;
    const mouthDrop = this.mouthSpanWorld * 0.34;
    const mouthCenterX = this.mouthWorld.x;

    // Position the recessed oral cavity plane cleanly behind the parted lips
    if (this.oralMesh) {
      const mx = this.mouthWorld.x - pivX;
      const my = this.mouthWorld.y - mOpen * mouthDrop * 0.06 - pivY;
      const mz = this.mouthWorld.z - 0.055 - pivZ;
      const rmx = e[0] * mx + e[4] * my + e[8] * mz + pivX + headTx;
      const rmy = e[1] * mx + e[5] * my + e[9] * mz + pivY + headTy;
      const rmz = e[2] * mx + e[6] * my + e[10] * mz + pivZ;
      this.oralMesh.position.set(rmx, rmy, rmz);
      this.oralMesh.quaternion.copy(qHead);
      this.oralMesh.scale.set(
        faceScale * (0.86 + mWidth * 0.14),
        faceScale * clamp(0.38 + mOpen * 0.62, 0.34, 1.05),
        1,
      );
      this.oralMesh.visible = mOpen > 0.025;
    }

    const n = this.vertexCount;
    for (let i = 0; i < n; i++) {
      let lx = this.restX[i];
      let ly = this.restY[i];
      let lz = this.restZ[i];
      const p3 = i * 3;

      // Head Layer expressions
      const elu = this.eyeUpperLW[i];
      const ell = this.eyeLowerLW[i];
      if (elu > 0.005) {
        ly -= (blinkL >= 0 ? blinkL * eyeDropL * 0.85 : blinkL * eyeDropL * 0.45 * eyeScale) * elu;
      }
      if (ell > 0.005) {
        ly += (blinkL >= 0 ? blinkL * eyeDropL * 0.2 : blinkL * eyeDropL * 0.12 * eyeScale) * ell;
        ly += duchenneSquint * eyeDropL * 0.2 * ell;
      }

      const eru = this.eyeUpperRW[i];
      const erl = this.eyeLowerRW[i];
      if (eru > 0.005) {
        ly -= (blinkR >= 0 ? blinkR * eyeDropR * 0.85 : blinkR * eyeDropR * 0.45 * eyeScale) * eru;
      }
      if (erl > 0.005) {
        ly += (blinkR >= 0 ? blinkR * eyeDropR * 0.2 : blinkR * eyeDropR * 0.12 * eyeScale) * erl;
        ly += duchenneSquint * eyeDropR * 0.2 * erl;
      }

      const irL = this.irisLW[i];
      const irR = this.irisRW[i];
      if (irL > 0.01) {
        lx += pose.gazeX * 0.013 * eyeScale * irL;
        ly -= pose.gazeY * 0.009 * eyeScale * irL;
      }
      if (irR > 0.01) {
        lx += pose.gazeX * 0.013 * eyeScale * irR;
        ly -= pose.gazeY * 0.009 * eyeScale * irR;
      }

      const brL = this.browRaiseLW[i];
      const brR = this.browRaiseRW[i];
      const bf = this.browFurrowW[i];
      if (brL > 0.005) ly += pose.browRaiseLeft * 0.032 * deform * brL;
      if (brR > 0.005) ly += pose.browRaiseRight * 0.032 * deform * brR;
      if (bf > 0.005) {
        ly -= pose.browFurrow * 0.022 * deform * bf;
        const dir = lx < pivX ? 1 : -1;
        lx += dir * pose.browFurrow * 0.018 * deform * bf;
      }

      const ckl = this.cheekLiftW[i];
      if (ckl > 0.005 && Math.abs(mSmile) > 0.01) {
        ly += mSmile * 0.026 * deform * ckl;
        lx += (lx < mouthCenterX ? -1 : 1) * Math.max(0, mSmile) * 0.009 * deform * ckl;
        lz += Math.max(0, mSmile) * 0.012 * deform * ckl;
      }

      const nw = this.nostrilW[i];
      if (nw > 0.005) {
        lx += (lx < pivX ? -1 : 1) * (Math.max(0, mSmile) * 0.006 + mOpen * 0.004) * deform * nw;
      }

      const jw = this.jawW[i];
      if (jw > 0.005 && mOpen > 0.005) {
        ly -= mOpen * mouthDrop * 0.9 * jw;
        lz -= mOpen * 0.022 * jw;
      }

      const ulw = this.upperLipW[i];
      const llw = this.lowerLipW[i];
      if (ulw > 0.005) {
        ly += mOpen * mouthDrop * 0.30 * ulw;
        ly += mSmile * 0.008 * ulw;
        lx = mouthCenterX + (lx - mouthCenterX) * (1 + (mWidth - 1) * 0.55 * ulw);
      }
      if (llw > 0.005) {
        ly -= mOpen * mouthDrop * 0.54 * llw;
        lx = mouthCenterX + (lx - mouthCenterX) * (1 + (mWidth - 1) * 0.55 * llw);
      }

      const mcl = this.mouthCornerLW[i];
      const mcr = this.mouthCornerRW[i];
      if (mcl > 0.005) {
        lx -= mSmile * 0.024 * mcl;
        ly += mSmile * 0.028 * mcl;
        lx = mouthCenterX + (lx - mouthCenterX) * (1 + (mWidth - 1) * 0.55 * mcl);
      }
      if (mcr > 0.005) {
        lx += mSmile * 0.024 * mcr;
        ly += mSmile * 0.028 * mcr;
        lx = mouthCenterX + (lx - mouthCenterX) * (1 + (mWidth - 1) * 0.55 * mcr);
      }

      // Unified smooth anatomical 3D head + neck twist over grounded shoulders
      const hw = this.torsoFollowW[i];
      const sw = (1 - hw) * this.edgePinW[i] * clamp(bodyFollow * 0.18, 0, 0.22);

      const hdx = (lx - pivX) * (1 + (faceScale - 1) * hw);
      const hdy = (ly - pivY) * (1 + (faceScale - 1) * hw);
      const hdz = lz - pivZ;

      const hx = e[0] * hdx + e[4] * hdy + e[8] * hdz + pivX + headTx;
      const hy = e[1] * hdx + e[5] * hdy + e[9] * hdz + pivY + headTy;
      const hz = e[2] * hdx + e[6] * hdy + e[10] * hdz + pivZ;

      const tx = et[0] * hdx + et[4] * hdy + et[8] * hdz + pivX + headTx * 0.28 * bodyFollow;
      const ty = et[1] * hdx + et[5] * hdy + et[9] * hdz + pivY + headTy * 0.22 * bodyFollow;
      const tz = et[2] * hdx + et[6] * hdy + et[10] * hdz + pivZ;

      const keepRest = Math.max(0, 1 - hw - sw);
      this.headPosArr[p3] = lx * keepRest + hx * hw + tx * sw;
      this.headPosArr[p3 + 1] = ly * keepRest + hy * hw + ty * sw;
      this.headPosArr[p3 + 2] = lz * keepRest + hz * hw + tz * sw;
    }

    const cols = GRID_COLS;
    const rows = GRID_ROWS;
    for (let r = 0; r < rows; r++) {
      const rUp = Math.max(0, r - 1);
      const rDn = Math.min(rows - 1, r + 1);
      for (let c = 0; c < cols; c++) {
        const cL = Math.max(0, c - 1);
        const cR = Math.min(cols - 1, c + 1);

        const iL = (r * cols + cL) * 3;
        const iR = (r * cols + cR) * 3;
        const iU = (rUp * cols + c) * 3;
        const iD = (rDn * cols + c) * 3;

        const ux = this.headPosArr[iR] - this.headPosArr[iL];
        const uy = this.headPosArr[iR + 1] - this.headPosArr[iL + 1];
        const uz = this.headPosArr[iR + 2] - this.headPosArr[iL + 2];

        const vx = this.headPosArr[iU] - this.headPosArr[iD];
        const vy = this.headPosArr[iU + 1] - this.headPosArr[iD + 1];
        const vz = this.headPosArr[iU + 2] - this.headPosArr[iD + 2];

        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;

        const idx3 = (r * cols + c) * 3;
        this.headNormArr[idx3] = nx;
        this.headNormArr[idx3 + 1] = ny;
        this.headNormArr[idx3 + 2] = nz;
      }
    }

    (this.headGeometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.headGeometry.attributes.normal as THREE.BufferAttribute).needsUpdate = true;
    (this.torsoGeometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  public render(
    canvas: HTMLCanvasElement,
    zoom: number,
    lighting: LightingPresetConfig,
    pose: AvatarPoseState,
    showMeshOverlay: boolean,
  ): void {
    const renderer = this.renderer;
    const scene = this.scene;
    const camera = this.camera;
    if (!renderer || !scene || !camera || !this.ready) return;

    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (
      canvas.width !== Math.floor(w * dpr) ||
      canvas.height !== Math.floor(h * dpr)
    ) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
    }

    const viewAspect = w / h;
    camera.aspect = viewAspect;
    const halfFovRad = (26 * Math.PI) / 360;
    const tanHalf = Math.tan(halfFovRad);
    const fitHeightZ = 1.0 / tanHalf;
    const fitWidthZ = (this.imageAspect / viewAspect) / tanHalf;
    const baseZ = Math.max(fitHeightZ, fitWidthZ);
    const camZ = baseZ / clamp(zoom, 0.5, 2.5);
    camera.position.set(0, 0, camZ);
    camera.updateProjectionMatrix();

    if (this.bgMesh) {
      const bgScale = (camZ - this.bgMesh.position.z) / Math.max(0.1, camZ);
      this.bgMesh.scale.set(bgScale, bgScale, 1);
    }

    // Pose-driven Nano Banana 3 multi-view blend weights
    const leftW = this.hasLeftView ? clamp(-pose.headYaw / 22, 0, 1) : 0;
    const rightW = this.hasRightView ? clamp(pose.headYaw / 22, 0, 1) : 0;

    if (this.headMaterial) {
      const u = this.headMaterial.uniforms;
      u.u_leftWeight.value = leftW;
      u.u_rightWeight.value = rightW;
      u.u_mouthOpen.value = pose.mouthOpen;
      u.u_blinkLeft.value = clamp(1 - pose.eyeOpenLeft, 0, 1);
      u.u_blinkRight.value = clamp(1 - pose.eyeOpenRight, 0, 1);
      u.u_brightness.value = lighting.brightness;
      u.u_contrast.value = lighting.contrast;
      u.u_saturation.value = lighting.saturation;
      u.u_warmth.value = lighting.warmth;
      u.u_vignette.value = lighting.vignette;
    }

    if (this.torsoMaterial) {
      const u = this.torsoMaterial.uniforms;
      u.u_brightness.value = lighting.brightness;
      u.u_contrast.value = lighting.contrast;
      u.u_saturation.value = lighting.saturation;
      u.u_warmth.value = lighting.warmth;
      u.u_vignette.value = lighting.vignette;
    }

    if (this.bgMaterial) {
      const u = this.bgMaterial.uniforms;
      u.u_brightness.value = lighting.brightness;
      u.u_contrast.value = lighting.contrast;
      u.u_saturation.value = lighting.saturation;
      u.u_warmth.value = lighting.warmth;
      u.u_vignette.value = lighting.vignette;
    }

    if (this.oralMaterial) {
      this.oralMaterial.uniforms.u_mouthOpen.value = pose.mouthOpen;
      this.oralMaterial.uniforms.u_brightness.value = lighting.brightness;
    }

    if (this.headWireMesh) {
      this.headWireMesh.visible = showMeshOverlay;
    }

    renderer.render(scene, camera);
  }

  public dispose(): void {
    this.headGeometry?.dispose();
    this.torsoGeometry?.dispose();
    this.headMaterial?.dispose();
    this.torsoMaterial?.dispose();
    this.bgMaterial?.dispose();
    this.oralMaterial?.dispose();
    this.rgbTexture?.dispose();
    this.maskTexture?.dispose();
    this.bgTexture?.dispose();
    this.leftTexture?.dispose();
    this.rightTexture?.dispose();
    this.oralTexture?.dispose();
    this.renderer?.dispose();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.boundCanvas = null;
  }
}
