import { clipRate } from "@/lib/review-frames";
import { attachmentLimitBytes } from "@/lib/attachment-limits";
import { ignoredEntry, videoExtension } from "@/lib/delivery-archive";

type VideoFile = {name: string; blob: Blob};
export type Clip = { name: string; url: string; fps?:number };

// Extract only video into memory. Never unpack user-provided paths onto disk.
export async function archiveVideos(path: string, signal: AbortSignal, rar: boolean) {
  const response = await fetch(path, { signal, mode: "same-origin" });
  if (!response.ok) throw new Error("附件读取失败");
  const archive = await response.blob();
  if (archive.size > attachmentLimitBytes) throw new Error("附件过大");
  signal.throwIfAborted();
  const clips = rar ? await rarVideos(archive, signal) : await zipVideos(archive, signal);
  signal.throwIfAborted();
  const rates=await Promise.all(clips.map(clip=>clipRate(clip.blob)));
  signal.throwIfAborted();
  return clips.map(({name, blob},index) => {
    const ext = name.match(videoExtension)?.[1].toLowerCase();
    const type = ext === "ogv" ? "ogg" : ext === "mov" ? "quicktime" : ext === "m4v" ? "mp4" : ext;
    return {name, fps:rates[index], url: URL.createObjectURL(blob.slice(0,blob.size,"video/" + type))};
  });
}

async function rarVideos(archive: Blob, signal: AbortSignal) {
  const worker = new Worker(new URL("./rar-worker.ts", import.meta.url));
  try {
    return await new Promise<VideoFile[]>((resolve,reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), {once:true});
      worker.onmessage = event => event.data ? resolve(event.data) : reject(new Error("RAR 预览失败"));
      worker.onerror = reject;
      worker.postMessage(archive);
    });
  } finally {
    worker.terminate();
  }
}

async function zipVideos(archive: Blob, signal: AbortSignal) {
  const { ZipReader, BlobReader } = await import("@zip.js/zip.js");
  const reader = new ZipReader(new BlobReader(archive), { useWebWorkers: false });
  const clips: VideoFile[] = [];
  let count = 0;
  let remaining = attachmentLimitBytes * 2;
  try {
    for await (const entry of reader.getEntriesGenerator()) {
      signal.throwIfAborted();
      if (++count > 1500) throw new Error("文件数量过多");
      const name = entry.filename.replaceAll("\\", "/");
      if (entry.directory || entry.encrypted || ignoredEntry.test(name) || !videoExtension.test(name) || !entry.uncompressedSize) continue;
      if (entry.uncompressedSize > remaining || clips.length >= 12) throw new Error("预览容量超限");
      const chunks: BlobPart[] = [];
      await entry.getData(new WritableStream<Uint8Array>({
        write(chunk) {
          remaining -= chunk.byteLength;
          if (remaining < 0) throw new Error("预览容量超限");
          chunks.push(new Uint8Array(chunk));
        },
      }), { signal, checkSignature: true });
      clips.push({ name, blob: new Blob(chunks) });
    }
  } finally {
    await reader.close();
  }
  return clips;
}
