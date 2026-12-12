import type { File } from "node:buffer";
import { first, type Sql } from "./db";
import { InputError } from "./input";
import { attachment, discardAttachment, saveAttachment } from "./storage";
import { attachmentLimitBytes, attachmentLimitMb } from "./attachment-limits";

export const mediaTypes = {
  mp4: "video/mp4", zip: "application/zip", pdf: "application/pdf", blend: "application/octet-stream",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
} as const;
type Extension = keyof typeof mediaTypes;

export function assetFiles(data: FormData, fields: readonly (readonly [string, readonly Extension[]])[]) {
  const files = new Map<string, { file: File; extension: Extension }>();
  let bytes = 0;
  for (const [field, extensions] of fields) {
    const file = attachment(data, field);
    if (!file) continue;
    const extension = extensions.find(ext => file.name.toLowerCase().endsWith("." + ext));
    if (!extension) throw new InputError(`「${file.name}」须为 ${extensions.map(ext => ext.toUpperCase()).join("、")} 文件`);
    bytes += file.size;
    files.set(field, { file, extension });
  }
  if (bytes > attachmentLimitBytes) throw new InputError(`一次上传的附件总大小不能超过 ${attachmentLimitMb} MB`);
  return files;
}

export async function storeAssets(tx: Sql, files: ReturnType<typeof assetFiles>, kind: "task" | "course", stored: string[]) {
  const urls = new Map<string, string>();
  for (const [field, { file, extension }] of files) {
    const key = await saveAttachment(file);
    stored.push(key);
    const asset = await first<{ id: string }>(tx, `INSERT INTO platform_assets(attachment_key,name,content_type,size_bytes,purpose)
      VALUES($1,$2,$3,$4,$5) RETURNING id`, [key, file.name, mediaTypes[extension], file.size, kind]);
    if (!asset) throw new Error("Asset insert returned no row");
    urls.set(field, `/media/${asset.id}/file.${extension}`);
  }
  return urls;
}

export async function discardUnstoredAssets(sql: Sql, keys: string[]) {
  if (!keys.length) return;
  const result = await sql.query<{ attachment_key: string }>(
    "SELECT attachment_key FROM platform_assets WHERE attachment_key=ANY($1::uuid[])", [keys]).catch(() => null);
  if (!result) return;
  const registered = new Set(result.rows.map(row => row.attachment_key));
  await Promise.allSettled(keys.filter(key => !registered.has(key)).map(discardAttachment));
}
