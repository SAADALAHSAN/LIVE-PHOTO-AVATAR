import { FaceLandmarker, FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import type { DetectedFaceInfo, LandmarkPoint } from '../types/avatar';

const LOCAL_WASM_PATH = '/mediapipe/wasm';
const CDN_WASM_PATH =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm';

const LOCAL_MODEL_PATH = '/mediapipe/models/face_landmarker.task';
const CDN_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const LOCAL_SEG_MODEL_PATH = '/mediapipe/models/selfie_segmenter.tflite';
const CDN_SEG_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

let imageLandmarkerPromise: Promise<FaceLandmarker> | null = null;
let videoLandmarkerPromise: Promise<FaceLandmarker> | null = null;
let imageSegmenterPromise: Promise<ImageSegmenter> | null = null;

async function initWithPaths(
  wasmPath: string,
  modelPath: string,
  runningMode: 'IMAGE' | 'VIDEO',
  delegate: 'GPU' | 'CPU',
): Promise<FaceLandmarker> {
  const vision = await FilesetResolver.forVisionTasks(wasmPath);
  return await FaceLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: modelPath,
      delegate,
    },
    runningMode,
    numFaces: runningMode === 'IMAGE' ? 5 : 1,
    minFaceDetectionConfidence: 0.45,
    minFacePresenceConfidence: 0.45,
    minTrackingConfidence: 0.45,
    outputFaceBlendshapes: runningMode === 'VIDEO',
    outputFacialTransformationMatrixes: runningMode === 'VIDEO',
  });
}

async function createFaceLandmarker(runningMode: 'IMAGE' | 'VIDEO'): Promise<FaceLandmarker> {
  try {
    return await initWithPaths(LOCAL_WASM_PATH, LOCAL_MODEL_PATH, runningMode, 'GPU');
  } catch {
    try {
      return await initWithPaths(LOCAL_WASM_PATH, LOCAL_MODEL_PATH, runningMode, 'CPU');
    } catch {
      return await initWithPaths(CDN_WASM_PATH, CDN_MODEL_PATH, runningMode, 'CPU');
    }
  }
}

export async function getImageFaceLandmarker(): Promise<FaceLandmarker> {
  if (!imageLandmarkerPromise) {
    imageLandmarkerPromise = createFaceLandmarker('IMAGE').catch((err) => {
      imageLandmarkerPromise = null;
      throw err;
    });
  }
  return imageLandmarkerPromise;
}

export async function getVideoFaceLandmarker(): Promise<FaceLandmarker> {
  if (!videoLandmarkerPromise) {
    videoLandmarkerPromise = createFaceLandmarker('VIDEO').catch((err) => {
      videoLandmarkerPromise = null;
      throw err;
    });
  }
  return videoLandmarkerPromise;
}

async function createImageSegmenter(): Promise<ImageSegmenter> {
  const init = async (wasmPath: string, modelPath: string, delegate: 'GPU' | 'CPU') => {
    const vision = await FilesetResolver.forVisionTasks(wasmPath);
    return await ImageSegmenter.createFromOptions(vision, {
      baseOptions: { modelAssetPath: modelPath, delegate },
      runningMode: 'IMAGE',
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    });
  };
  try {
    return await init(LOCAL_WASM_PATH, LOCAL_SEG_MODEL_PATH, 'GPU');
  } catch {
    try {
      return await init(LOCAL_WASM_PATH, LOCAL_SEG_MODEL_PATH, 'CPU');
    } catch {
      return await init(CDN_WASM_PATH, CDN_SEG_MODEL_PATH, 'CPU');
    }
  }
}

export async function segmentPortraitPerson(
  image: HTMLImageElement,
): Promise<{ mask: Float32Array; width: number; height: number } | null> {
  try {
    if (!imageSegmenterPromise) {
      imageSegmenterPromise = createImageSegmenter().catch((err) => {
        imageSegmenterPromise = null;
        throw err;
      });
    }
    const segmenter = await imageSegmenterPromise;
    const maxDim = 512;
    const scale = Math.min(1, maxDim / Math.max(image.naturalWidth, image.naturalHeight));
    const w = Math.max(1, Math.round(image.naturalWidth * scale));
    const h = Math.max(1, Math.round(image.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, w, h);

    const result = segmenter.segment(canvas);
    const confMask = result.confidenceMasks?.[0];
    if (!confMask) return null;

    // MediaPipe selfie_segmenter outputs confidence for foreground (or index 0 = background depending on model;
    // selfie_segmenter float16 outputs person confidence in [0..1], copy safely before closing)
    const raw = confMask.getAsFloat32Array();
    const copy = new Float32Array(raw.length);
    copy.set(raw);
    const mw = confMask.width;
    const mh = confMask.height;
    result.close();

    // Check corners to verify polarity (corners of portrait are usually background -> low score)
    const cornerAvg =
      (copy[0] +
        copy[mw - 1] +
        copy[(mh - 1) * mw] +
        copy[mh * mw - 1]) *
      0.25;
    const centerVal = copy[Math.floor(mh * 0.45) * mw + Math.floor(mw * 0.5)];
    if (cornerAvg > centerVal) {
      for (let i = 0; i < copy.length; i++) {
        copy[i] = 1 - copy[i];
      }
    }

    return { mask: copy, width: mw, height: mh };
  } catch {
    return null;
  }
}

export async function preloadFaceLandmarkers(): Promise<void> {
  await getImageFaceLandmarker();
}

export async function analyzePhotoFaces(image: HTMLImageElement): Promise<DetectedFaceInfo[]> {
  const landmarker = await getImageFaceLandmarker();

  // Draw onto an offscreen canvas capped at 1280px for reliable, fast MediaPipe inference
  const maxDim = 1280;
  const scale = Math.min(1, maxDim / Math.max(image.naturalWidth, image.naturalHeight));
  const targetW = Math.max(1, Math.round(image.naturalWidth * scale));
  const targetH = Math.max(1, Math.round(image.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to create offscreen 2D canvas for face analysis.');
  }
  ctx.drawImage(image, 0, 0, targetW, targetH);

  const result = landmarker.detect(canvas);
  const rawFaces = result.faceLandmarks ?? [];

  const faces: DetectedFaceInfo[] = rawFaces
    .map((landmarks, idx) => {
      const pts: LandmarkPoint[] = landmarks.map((lm) => ({
        x: lm.x,
        y: lm.y,
        z: lm.z ?? 0,
      }));

      let minX = 1;
      let minY = 1;
      let maxX = 0;
      let maxY = 0;
      for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }

      const width = Math.max(0.001, maxX - minX);
      const height = Math.max(0.001, maxY - minY);

      return {
        index: idx,
        landmarks: pts,
        boundingBox: {
          xMin: minX,
          yMin: minY,
          width,
          height,
        },
        confidence: Math.min(1, Math.max(0.5, width * height * 12)),
      };
    })
    .filter((f) => f.boundingBox.width > 0.04 && f.boundingBox.height > 0.05);

  return faces;
}
