/**
 * Compress an uploaded/captured image file into a compact base64 JPEG Data URL
 * sized safely for Google Sheets cells (< 32KB) while remaining crisp on product cards.
 */
export async function compressImageToDataUrl(file: File, maxDim = 360, maxChars = 32000): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Tệp ảnh không hợp lệ.'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  let targetDim = maxDim;
  let quality = 0.78;
  let result = '';

  for (let attempt = 0; attempt < 5; attempt++) {
    let w = img.width;
    let h = img.height;
    if (w > targetDim || h > targetDim) {
      if (w >= h) {
        h = Math.round((h * targetDim) / w);
        w = targetDim;
      } else {
        w = Math.round((w * targetDim) / h);
        h = targetDim;
      }
    }
    canvas.width = Math.max(1, w);
    canvas.height = Math.max(1, h);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    result = canvas.toDataURL('image/jpeg', quality);
    if (result.length <= maxChars) return result;

    quality -= 0.14;
    if (quality < 0.35) {
      quality = 0.6;
      targetDim = Math.round(targetDim * 0.72);
    }
  }

  return result.length <= 44000 ? result : '';
}
