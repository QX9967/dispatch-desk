import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chmod, rename, rm, stat } from "node:fs/promises";
import { promisify } from "node:util";

const run = promisify(execFile);
export const previewKey = (key: string) => key + ".preview.mp4";

export async function fileSize(path: string) {
  try {
    const file = await stat(path);
    return file.isFile() ? file.size : 0;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return 0;
    throw error;
  }
}

// Only publish complete files. An unavailable encoder must never block original playback.
export async function encodePreview(ffmpeg: string, input: string) {
  const temp = input + "." + randomUUID() + ".tmp";
  try {
    await run(ffmpeg, [
      "-nostdin", "-loglevel", "error", "-xerror", "-protocol_whitelist", "file",
      "-threads", "3", "-f", "mov", "-i", input,
      "-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", "-1", "-map_chapters", "-1",
      "-vf", "scale=w=min(1280\\,iw):h=min(1440\\,ih):force_original_aspect_ratio=decrease:force_divisible_by=2",
      "-c:v", "libx264", "-threads", "3", "-preset", "veryfast", "-crf", "22",
      "-maxrate", "2800k", "-bufsize", "4200k", "-pix_fmt", "yuv420p", "-g", "48",
      "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", "-f", "mp4", temp,
    ], { timeout: 15 * 60_000, killSignal: "SIGKILL" });
    if (!await fileSize(temp)) throw new Error("Empty task preview");
    await chmod(temp, 0o600);
    const dest = previewKey(input);
    await rename(temp, dest);
    // A task may have been permanently deleted while FFmpeg held the input open.
    if (!await fileSize(input)) await rm(dest, { force: true });
  } finally {
    await rm(temp, { force: true });
  }
}
