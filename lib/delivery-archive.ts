export const archiveAccept = ".zip,.rar";
export const archiveError = "请上传一个 ZIP 或 RAR 压缩包。";
export const deliveryChecklist = "压缩包内需包含 4 个文件：可编辑的 .blend 工程、白模视频、对比视频和源视频。";
export const videoExtension = /\.(mp4|webm|ogv|mov|m4v)$/i;
export const ignoredEntry = /(^|[\\/])(__MACOSX[\\/]|\.)/i;

export async function archiveIssue(file: {name: string; arrayBuffer(): Promise<ArrayBuffer>}) {
  const names = new Set<string>();
  let entries = 0;
  function inspect(name: string, directory: boolean, encrypted: boolean, size: number) {
    if (++entries > 1500) throw new Error();
    if (directory || ignoredEntry.test(name)) return;
    if (encrypted) throw new Error();
    if (size > 0) names.add(name.replaceAll("\\", "/"));
  }
  try {
    if (/\.zip$/i.test(file.name)) {
      const { ZipReader, Uint8ArrayReader } = await import("@zip.js/zip.js");
      const reader = new ZipReader(new Uint8ArrayReader(new Uint8Array(await file.arrayBuffer())), {useWebWorkers:false});
      try {
        for await (const entry of reader.getEntriesGenerator()) {
          inspect(entry.filename, entry.directory, entry.encrypted, entry.uncompressedSize);
        }
      } finally {
        await reader.close();
      }
    } else if (/\.rar$/i.test(file.name)) {
      const { createExtractorFromData } = await import("node-unrar-js");
      const extractor = await createExtractorFromData({data:await file.arrayBuffer()});
      const {arcHeader, fileHeaders} = extractor.getFileList();
      if (arcHeader.flags.volume) return "请上传单个完整压缩包，不支持分卷。";
      for (const entry of fileHeaders) {
        inspect(entry.name, entry.flags.directory, entry.flags.encrypted, entry.unpSize);
      }
    } else return archiveError;
  } catch {
    return "无法读取压缩包，请确认格式正确、文件完整且未加密。";
  }
  const files = [...names];
  if (!files.some(name => /\.blend$/i.test(name)) || files.filter(name => videoExtension.test(name)).length < 3) {
    return deliveryChecklist + "视频支持 MP4、MOV、M4V、WebM、OGV。";
  }
  return null;
}
