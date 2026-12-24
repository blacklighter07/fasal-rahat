/** फोटो को फोन पर ही छोटा करता है (धीमे नेटवर्क के लिए)। कैनवास से गुज़रने पर EXIF भी हट जाता है। */
export async function shrinkPhoto(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1100 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL("image/jpeg", 0.6).split(",")[1]!;
}
