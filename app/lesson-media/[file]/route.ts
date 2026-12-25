import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { dataDir } from "@/lib/db";
import { requestedRange } from "@/lib/media-range";
import { lessonFiles } from "@/lib/mistakes";
import lessons from "@/lib/mistakes.json";

const allowed = lessonFiles(lessons);

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file: name } = await params;
  // An extensionless URL keeps the CDN from caching a chunked MP4 as a non-seekable 200.
  const file = /^[a-f0-9]{24}$/.test(name) ? name + ".mp4" : name;
  if (!allowed.has(file)) return new Response(null, { status: 404 });
  const path = join(dataDir, "lessons", file);
  const info = await stat(path).catch(error => {
    if (error.code !== "ENOENT") throw error;
  });
  if (!info?.isFile()) return new Response(null, { status: 404 });
  const { size } = info;
  const header = request.headers.get("range");
  const range = header ? requestedRange(header, size) : undefined;
  if (header && !range) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  const headers = new Headers({
    "Content-Type": file.endsWith(".mp4") ? "video/mp4" : file.endsWith(".jpg") ? "image/jpeg" : "image/webp",
    "Content-Length": String(range ? range.end - range.start + 1 : size),
    "Accept-Ranges": "bytes",
    "Cache-Control": file.endsWith(".mp4") ? "private, no-store, no-transform" : "public, max-age=86400",
    "X-Content-Type-Options": "nosniff",
  });
  if (range) headers.set("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
  const stream = Readable.toWeb(createReadStream(path, range)) as ReadableStream<Uint8Array>;
  return new Response(stream, { status: range ? 206 : 200, headers });
}
