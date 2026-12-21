import { File } from "node:buffer";
import sharp from "sharp";
import { db, type Sql } from "./db";
import { InputError } from "./input";
import { screenshotFormatError, screenshotIssue } from "./screenshot-rules";
import { discardAttachment, saveAttachment } from "./storage";

// Read the image data before storing it. File names and browser MIME types are untrusted.
async function verifyScreenshot(file: File) {
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000 });
    const { format, pages } = await image.metadata();
    if (file.type !== "image/" + format || (pages ?? 1) > 1) throw new Error("Invalid screenshot format");
    await image.resize(1, 1).raw().toBuffer();
  } catch {
    throw new InputError("无法读取截图，请上传有效的 PNG、JPG 或 WebP 静态图片（不超过 4000 万像素）。");
  }
}

// Stage files before taking row locks. Only link them to the submission verified by the review.
export async function reviewWithScreenshots(data: FormData, decision: unknown,
  review: (tx: Sql) => Promise<string | null | undefined>) {
  const files = data.getAll("screenshots").map(value => {
    if (!(value instanceof File)) throw new InputError(screenshotFormatError);
    return value;
  });
  if (files.length && decision !== "revise") throw new InputError("仅打回修改时可以附上问题截图。");
  const error = screenshotIssue(files);
  if (error) throw new InputError(error);
  const sql = await db();
  const keys: string[] = [];
  try {
    for (const file of files) {
      await verifyScreenshot(file);
      keys.push(await saveAttachment(file));
    }
    await sql.transaction(async tx => {
      const submission = await review(tx);
      if (!keys.length) return;
      if (!submission) throw new InputError("找不到本次审核对应的提交记录。");
      await tx.query(`INSERT INTO review_screenshots(submission_id,position,attachment_key,image_type)
        SELECT $1, ordinality, key, mime FROM unnest($2::uuid[], $3::text[]) WITH ORDINALITY AS images(key,mime,ordinality)`,
        [submission, keys, files.map(file => file.type)]);
    });
  } catch (error) {
    // If a commit response was lost, never remove files that may already be in use.
    if (keys.length) {
      const saved = await sql.query("SELECT 1 FROM review_screenshots WHERE attachment_key=ANY($1::uuid[])", [keys]).catch(() => null);
      if (saved && !saved.rows.length) await Promise.allSettled(keys.map(discardAttachment));
    }
    throw error;
  }
}
