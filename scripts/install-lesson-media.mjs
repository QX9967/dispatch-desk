// Run with Node 24. Only exact source hashes in the public teaching catalog may be installed.
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import lessons from "../lib/mistakes.json" with { type: "json" };
import { lessonFiles } from "../lib/mistakes.ts";

const source = process.argv[2] || "白模错题集";
const dest = join(process.env.APP_DATA_DIR || ".data", "lessons");
const pending = lessonFiles(lessons);
const total = pending.size;
await mkdir(dest, { recursive: true });
for (const [folder, ext] of [["演示素材/样片", "mp4"], ["演示素材/原图", "webp"], ["FAQ知识库/预览", "jpg"]]) {
  const path = join(source, folder);
  for (const name of await readdir(path)) {
    if (!/^[a-f0-9]+\.(mp4|png|jpg|jpeg)$/i.test(name)) continue;
    const bytes = await readFile(join(path, name));
    const file = createHash("sha256").update(bytes).digest("hex").slice(0, 24) + "." + ext;
    if (!pending.delete(file)) continue;
    // Re-encode images without metadata. Videos are the silent previews only.
    const output = ext === "mp4" ? bytes : await sharp(bytes).toFormat(ext, { quality: 90 }).toBuffer();
    await writeFile(join(dest, file), output);
  }
}
if (pending.size) throw new Error("缺少教学素材 " + [...pending].join(", "));
console.log("已安装 " + total + " 个教学文件到 " + dest);
