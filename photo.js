// Opening photos: upright, without colour conversion, so the numbers match those used in the study.
export async function open(file) {
  const o = { imageOrientation: 'from-image', colorSpaceConversion: 'none' };
  let b = await createImageBitmap(file, o);
  if (b.width * b.height > 24e6) b = await createImageBitmap(file, { ...o, resizeWidth: Math.round(b.width * Math.sqrt(16e6 / (b.width * b.height))), resizeQuality: 'high' });
  return b;
}
export function pixels(b) {
  const c = document.createElement('canvas');
  c.width = b.width; c.height = b.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(b, 0, 0);
  return x.getImageData(0, 0, b.width, b.height).data.buffer;
}
// A first guess for the box: the middle of the photo.
export const start = b => { const m = Math.min(b.width, b.height) / 1.5; return [.5 - m / b.width / 2, .5 - m / b.height / 2, .5 + m / b.width / 2, .5 + m / b.height / 2]; };
