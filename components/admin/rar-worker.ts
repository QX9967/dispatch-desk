import { createExtractorFromData } from "node-unrar-js/esm/index.esm";
import { attachmentLimitBytes } from "@/lib/attachment-limits";
import { ignoredEntry, videoExtension } from "@/lib/delivery-archive";

// Keep synchronous RAR decompression and its temporary buffers off the review thread.
self.onmessage = async ({data}: MessageEvent<Blob>) => {
  try {
    const response = await fetch("/api/unrar");
    if (!response.ok) throw new Error();
    const extractor = await createExtractorFromData({ data: await data.arrayBuffer(), wasmBinary: await response.arrayBuffer() });
    let remaining = attachmentLimitBytes * 2;
    const names: string[] = [];
    for (const entry of extractor.getFileList().fileHeaders) {
      if (entry.flags.directory || entry.flags.encrypted || ignoredEntry.test(entry.name) || !videoExtension.test(entry.name)) continue;
      if (entry.unpSize <= 0 || (remaining -= entry.unpSize) < 0 || names.length >= 12) throw new Error();
      names.push(entry.name);
    }
    const clips = [];
    for (const {fileHeader, extraction} of extractor.extract({files:names}).files) {
      if (!extraction || extraction.length !== fileHeader.unpSize) throw new Error();
      clips.push({name:fileHeader.name, blob:new Blob([new Uint8Array(extraction)])});
    }
    self.postMessage(clips);
  } catch {
    self.postMessage(null);
  }
};
