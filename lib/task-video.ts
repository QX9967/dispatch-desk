// Read only MP4 box headers. The media payload can be much larger than the metadata.
type Source = { size: number; slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> } };
type Box = { start: number; end: number };

// Keep original links, external URLs and local editor blobs untouched.
export function taskPreviewUrl(url: string) {
  return /^\/media\/[a-f0-9-]{36}\/file\.mp4$/i.test(url) ? url + "?preview=1" : url;
}

export async function videoDurationMs(file: Source) {
  const invalid = "无法读取 MP4 视频时长，请检查原片是否完整。";
  let budget = 4096;
  async function* boxes({start, end}: Box) {
    while (start + 8 <= end) {
      if (--budget < 0) throw new Error(invalid);
      const header = new DataView(await file.slice(start, Math.min(start + 16, end)).arrayBuffer());
      const size = header.getUint32(0);
      const type = String.fromCharCode(...new Uint8Array(header.buffer, 4, 4));
      const bytes = size === 1 ? Number(header.getBigUint64(8)) : size || end - start;
      const body = start + (size === 1 ? 16 : 8);
      if (start + bytes > end || start + bytes < body) throw new Error(invalid);
      start += bytes;
      yield {type, start: body, end: start};
    }
  }

  let seconds = 0;
  let video = false;
  for await (const box of boxes({start: 0, end: file.size})) {
    if (box.type !== "moov") continue;
    for await (const child of boxes(box)) {
      if (child.type === "mvhd") {
        const view = new DataView(await file.slice(child.start, Math.min(child.end, child.start + 32)).arrayBuffer());
        const version = view.getUint8(0);
        if (version > 1) throw new Error(invalid);
        const scale = view.getUint32(version ? 20 : 12);
        const ticks = version ? Number(view.getBigUint64(24)) : view.getUint32(16);
        seconds = ticks / scale;
      }
      if (child.type === "trak" && !video) {
        for await (const track of boxes(child)) {
          if (track.type !== "mdia") continue;
          for await (const media of boxes(track)) {
            if (media.type !== "hdlr" || media.end - media.start < 12) continue;
            const handler = await file.slice(media.start + 8, media.start + 12).arrayBuffer();
            if (new DataView(handler).getUint32(0) === 0x76696465) video = true; // vide
          }
        }
      }
    }
    break;
  }
  if (!video || !seconds || !Number.isFinite(seconds)) throw new Error(invalid);
  if (seconds > 1000) throw new Error("原视频时长不能超过 1000 秒。");
  return Math.max(1, Math.round(seconds * 1000));
}

// Quotas and point rates use whole seconds. A small encoding offset should not add a full second.
export const taskSeconds = (ms: number) => Math.max(1, Math.round(ms / 1000));

export function durationLabel(ms: number) {
  const points = taskSeconds(ms);
  return ms === points * 1000 ? `${points} 秒` : `${ms / 1000} 秒 · 按 ${points} 秒计分`;
}
