/**
 * Reads an uploaded image File and resizes/compresses it to a JPEG data URL
 * (max 1024px edge) so it stays well under backend payload limits.
 */
export async function compressPrescriptionImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file (JPEG, PNG, or WebP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the selected image.'));
    el.src = rawDataUrl;
  });

  const maxEdge = 1024;
  const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas image processing is unavailable in this browser.');
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const compressed = canvas.toDataURL('image/jpeg', 0.72);
  if (compressed.length > 700_000) {
    return canvas.toDataURL('image/jpeg', 0.5);
  }
  return compressed;
}
