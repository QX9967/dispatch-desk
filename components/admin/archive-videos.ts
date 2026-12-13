import { attachmentLimitBytes } from "@/lib/attachment-limits";

export type Clip = { name: string; url: string };

// Extract only video into memory. Never unpack user-provided paths onto disk.
export async function archiveVideos(path: string, signal: AbortSignal) {
  const { ZipReader, BlobReader } = await import("@zip.js/zip.js");
  const response = await fetch(path, { signal, mode: "same-origin" });
  if (!response.ok) throw new Error("附件读取失败");
  const archive = await response.blob();
  if (archive.size > attachmentLimitBytes) throw new Error("附件过大");
  const reader = new ZipReader(new BlobReader(archive), { useWebWorkers: false });
  const clips: { name: string; blob: Blob }[] = [];
  let count = 0;
  let remaining = attachmentLimitBytes * 2;
  try {
    for await (const entry of reader.getEntriesGenerator()) {
      signal.throwIfAborted();
      if (++count > 1500) throw new Error("文件数量过多");
      const name = entry.filename.replaceAll("\\", "/");
      if (entry.directory || entry.encrypted || /(^|\/)(__MACOSX\/|\.)/i.test(name)) continue;
      const ext = name.match(/\.(mp4|webm|ogv|mov|m4v)$/i)?.[1].toLowerCase();
      if (!ext || !entry.uncompressedSize) continue;
      if (entry.uncompressedSize > remaining || clips.length >= 12) throw new Error("预览容量超限");
      const chunks: BlobPart[] = [];
      await entry.getData(new WritableStream<Uint8Array>({
        write(chunk) {
          remaining -= chunk.byteLength;
          if (remaining < 0) throw new Error("预览容量超限");
          chunks.push(new Uint8Array(chunk));
        },
      }), { signal, checkSignature: true });
      const type = ext === "ogv" ? "ogg" : ext === "mov" ? "quicktime" : ext === "m4v" ? "mp4" : ext;
      clips.push({ name, blob: new Blob(chunks, { type: "video/" + type }) });
    }
  } finally {
    await reader.close();
  }
  signal.throwIfAborted();
  return clips.map(({name, blob}) => ({name, url: URL.createObjectURL(blob)}));
}
