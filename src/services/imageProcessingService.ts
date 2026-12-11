import type { DetectedFaceInfo, UploadedPhotoState } from '../types/avatar';

const ACCEPTED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const ACCEPTED_EXTENSIONS = /\.(png|jpe?g|webp)$/i;
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export function validateImageFile(file: File): string | null {
  const validMime = ACCEPTED_MIME_TYPES.has(file.type.toLowerCase());
  const validExt = ACCEPTED_EXTENSIONS.test(file.name);
  if (!validMime && !validExt) {
    return 'Unsupported file format. Please upload a PNG, JPG, or WEBP portrait image.';
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'Image file is larger than 25 MB. Please choose a smaller portrait.';
  }
  return null;
}

export async function loadImageFromFile(file: File): Promise<UploadedPhotoState> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await loadImageElement(objectUrl);
    if (img.naturalWidth < 64 || img.naturalHeight < 64) {
      throw new Error('Image resolution is too small. Please upload at least a 64×64 portrait.');
    }

    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type || 'image/png',
      objectUrl,
      width: img.naturalWidth,
      height: img.naturalHeight,
      imageElement: img,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode the selected image file.'));
    img.src = src;
  });
}

export function cropFacePreviewDataUrl(
  image: HTMLImageElement,
  face: DetectedFaceInfo,
  size = 96,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const pad = 0.25;
  const box = face.boundingBox;
  const cx = (box.xMin + box.width * 0.5) * image.naturalWidth;
  const cy = (box.yMin + box.height * 0.5) * image.naturalHeight;
  const span = Math.max(box.width * image.naturalWidth, box.height * image.naturalHeight) * (1 + pad * 2);

  const sx = Math.max(0, cx - span * 0.5);
  const sy = Math.max(0, cy - span * 0.5);
  const sw = Math.min(image.naturalWidth - sx, span);
  const sh = Math.min(image.naturalHeight - sy, span);

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(image, sx, sy, sw, sh, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.85);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
