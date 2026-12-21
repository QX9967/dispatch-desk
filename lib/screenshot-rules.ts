export const screenshotLimit = 9;
export const screenshotMb = 10;
export const screenshotTypes = ["image/png", "image/jpeg", "image/webp"];
export const screenshotFormatError = "请上传 PNG、JPG 或 WebP 格式的截图。";

export function screenshotIssue(files: readonly Pick<File, "size" | "type">[]) {
  if (files.length > screenshotLimit) return `每次打回最多上传 ${screenshotLimit} 张截图。`;
  for (const file of files) {
    if (!screenshotTypes.includes(file.type)) return screenshotFormatError;
    if (!file.size) return "不能上传空截图。";
    if (file.size > screenshotMb * 1024 * 1024) return `每张截图不能超过 ${screenshotMb} MB。`;
  }
  return "";
}
