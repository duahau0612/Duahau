import type { UploadedPhoto } from '../types/arrangement';

const MAX_DIMENSION = 1024;
const JPEG_QUALITY = 0.82;

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc ảnh này. Vui lòng thử chọn ảnh khác.'));
    img.src = src;
  });
}

function drawCompressedJpeg(
  img: HTMLImageElement,
  maxDimension = MAX_DIMENSION
): { dataUrl: string; base64Data: string; sizeBytes: number } {
  let { naturalWidth: width, naturalHeight: height } = img;
  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
  }

  // White background avoids transparent PNG edges turning black in JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  const base64Data = dataUrl.split(',')[1] ?? '';
  const sizeBytes = Math.round((base64Data.length * 3) / 4);
  return { dataUrl, base64Data, sizeBytes };
}

export async function compressImageFile(file: File, prefix = 'img'): Promise<UploadedPhoto> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chỉ chọn tệp hình ảnh (JPG, PNG, WEBP, HEIC).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const { dataUrl, base64Data, sizeBytes } = drawCompressedJpeg(img, MAX_DIMENSION);
    return {
      id: createId(prefix),
      previewUrl: dataUrl,
      base64Data,
      mimeType: 'image/jpeg',
      fileName: file.name,
      sizeBytes,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function ensurePhotoBase64(
  photo: UploadedPhoto,
  maxDimension = MAX_DIMENSION
): Promise<{ base64Data: string; mimeType: string }> {
  if (maxDimension >= MAX_DIMENSION && photo.base64Data && photo.base64Data.length > 0) {
    return { base64Data: photo.base64Data, mimeType: photo.mimeType || 'image/jpeg' };
  }

  const img = await loadImageElement(photo.previewUrl);
  const { base64Data } = drawCompressedJpeg(img, maxDimension);
  return { base64Data, mimeType: 'image/jpeg' };
}

export function formatFileSizeKb(sizeBytes?: number): string {
  if (!sizeBytes) return '';
  if (sizeBytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;
  }
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}
