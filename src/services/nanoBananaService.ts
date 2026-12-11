import { loadImageElement } from './imageProcessingService';
import { analyzePhotoFaces } from './mediaPipeService';
import type {
  NanoBananaGenerateRequest,
  NanoBananaGenerateResponse,
  NanoBananaModelId,
  NanoBananaMultiViewRig,
  NanoBananaStatusResponse,
} from '../types/nanoBanana';

export async function fetchNanoBananaStatus(): Promise<NanoBananaStatusResponse> {
  try {
    const res = await fetch('/api/nano-banana/status');
    if (!res.ok) {
      return { serverKeyConfigured: false, defaultModel: 'gemini-nano-banana-3' };
    }
    return (await res.json()) as NanoBananaStatusResponse;
  } catch {
    return { serverKeyConfigured: false, defaultModel: 'gemini-nano-banana-3' };
  }
}

export function imageToJpegDataUrl(image: HTMLImageElement, maxDim = 1024): string {
  const scale = Math.min(1, maxDim / Math.max(image.naturalWidth, image.naturalHeight));
  const w = Math.max(64, Math.round(image.naturalWidth * scale));
  const h = Math.max(64, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.92);
}

function imageToCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  return canvas;
}

export async function generateNanoBananaRig(params: {
  sourceImage: HTMLImageElement;
  modelId: NanoBananaModelId;
  sessionApiKey?: string;
  consentGranted: boolean;
  portions?: Array<'leftView' | 'rightView' | 'openMouth' | 'depthMap'>;
}): Promise<{ rig: NanoBananaMultiViewRig; warnings: string[] }> {
  if (!params.consentGranted) {
    throw new Error('Explicit user consent is required before sending a photo to Nano Banana 3.');
  }

  const reqBody: NanoBananaGenerateRequest = {
    imageDataUrl: imageToJpegDataUrl(params.sourceImage),
    modelId: params.modelId,
    sessionApiKey: params.sessionApiKey,
    consentGranted: true,
    portions: params.portions ?? ['leftView', 'rightView', 'openMouth', 'depthMap'],
  };

  const res = await fetch('/api/nano-banana/generate-rig', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(reqBody),
  });

  const data = (await res.json()) as NanoBananaGenerateResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Nano Banana 3 proxy failed with HTTP ${res.status}`);
  }

  const rig = await buildRigFromDataUrls({
    modelUsed: data.modelUsed,
    leftViewDataUrl: data.leftViewDataUrl,
    rightViewDataUrl: data.rightViewDataUrl,
    openMouthDataUrl: data.openMouthDataUrl,
    depthMapDataUrl: data.depthMapDataUrl,
  });

  return { rig, warnings: data.warnings ?? [] };
}

export async function buildRigFromDataUrls(input: {
  modelUsed: string;
  leftViewDataUrl?: string;
  rightViewDataUrl?: string;
  openMouthDataUrl?: string;
  depthMapDataUrl?: string;
}): Promise<NanoBananaMultiViewRig> {
  const loadWithLandmarks = async (dataUrl?: string) => {
    if (!dataUrl) return { img: null, landmarks: null };
    const img = await loadImageElement(dataUrl);
    const faces = await analyzePhotoFaces(img);
    return {
      img,
      landmarks: faces[0]?.landmarks ?? null,
    };
  };

  const [leftRes, rightRes, mouthRes, depthImg] = await Promise.all([
    loadWithLandmarks(input.leftViewDataUrl),
    loadWithLandmarks(input.rightViewDataUrl),
    loadWithLandmarks(input.openMouthDataUrl),
    input.depthMapDataUrl ? loadImageElement(input.depthMapDataUrl) : Promise.resolve(null),
  ]);

  return {
    generatedAt: Date.now(),
    modelUsed: input.modelUsed,
    leftViewImage: leftRes.img,
    leftLandmarks: leftRes.landmarks,
    rightViewImage: rightRes.img,
    rightLandmarks: rightRes.landmarks,
    openMouthImage: mouthRes.img,
    openMouthLandmarks: mouthRes.landmarks,
    depthMapCanvas: depthImg ? imageToCanvas(depthImg) : null,
  };
}
