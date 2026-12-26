// Build a private, repeatable index. Optional second argument is an extracted original-media directory.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, writeFile, mkdir, copyFile, stat, rename } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { lessonFiles } from "../lib/mistakes.ts";
import lessons from "../lib/mistakes.json" with { type: "json" };

const source = process.argv[2] || "白模错题集";
const originals = process.argv[3] && resolve(process.argv[3]);
const dest = join(process.env.APP_DATA_DIR || ".data", "lesson-history");
await mkdir(dest, { recursive: true, mode: 0o700 });
const load = async name => JSON.parse(await readFile(join(source, "交接资料/导入数据", name + ".json"), "utf8"));
const records = new Map((await load("records")).map(r => [r.id, r]));
const media = new Map();
const approved = lessonFiles(lessons);
const digest = async path => {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex").slice(0,24);
};
for (const item of await load("media")) {
  const ext = /\.(mp4|png|jpg|jpeg|webp)$/i.exec(item.path)?.[1].toLowerCase();
  if (!ext) continue;
  if (originals) {
    const file = resolve(originals,item.path);
    if (!file.startsWith(originals + sep)) throw new Error("素材路径无效");
    if ((await stat(file).catch(() => null))?.isFile()) {
      const name = await digest(file) + "." + ext;
      await copyFile(file, join(dest,name));
      media.set(item.path,"private/" + name);
      continue;
    }
  }
  if (!item.demoPath) continue;
  const file = await digest(join(source,item.demoPath)) + (ext === "mp4" ? ".mp4" : ".webp");
  if (approved.has(file)) media.set(item.path, "lessons/" + file);
}
const history = (await load("cases")).map(c => {
  const r = records.get(c.recordId);
  const images = c.imgs.map((number,i) => ({
    number, time:c.times[i], verify:!!r.evidence[number-1]?.verify, file:media.get(r.截图[number-1])
  }));
  return { key:c.questionId+"-"+c.recordId, record:c.recordId, n:c.questionId, index:c.caseIndex+1,
    stage:r.stage, time:c.t, approx:c.approx, verify:c.verify, images, video:media.get(r.本轮[0]),
    original:media.get(r.源片[0]), revision:media.get(r.返修[0]) };
});
if (new Set(history.map(c=>c.key)).size!==history.length) throw new Error("历史索引重复");
await writeFile(join(dest,"index.tmp"), JSON.stringify(history), {mode:0o600});
await rename(join(dest,"index.tmp"),join(dest,"index.json"));
console.log("历史关联", history.length, "有本轮视频",history.filter(c=>c.video).length,"有截图",history.filter(c=>c.images.some(i=>i.file)).length);
