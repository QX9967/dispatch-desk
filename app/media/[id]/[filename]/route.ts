import { currentAccount } from "@/lib/auth";
import { db, first } from "@/lib/db";
import { uuid } from "@/lib/input";
import { requestedRange } from "@/lib/media-range";
import { loadAttachment, localPreview } from "@/lib/storage";

export async function GET(request: Request, { params }: { params: Promise<{ id: string; filename: string }> }) {
  const [actor, { id, filename }] = await Promise.all([currentAccount(), params]);
  const missing = () => new Response("附件不存在", { status: 404 });
  if (actor?.role === "customer" || !uuid(id) || !/^file\.(mp4|zip|blend|pdf|png|jpg|jpeg|webp)$/.test(filename)) return missing();
  const path = `/media/${id}/${filename}`;
  const asset = await first<{ attachment_key: string; name: string; content_type: string; size_bytes: number; purpose: string }>(await db(), `
    SELECT a.* FROM platform_assets a WHERE a.id=$1 AND (
      (a.purpose='task' AND $4)
      OR EXISTS (SELECT 1 FROM tasks t WHERE t.preview_url=$2 AND ( $4 OR (t.active AND NOT t.is_draft AND t.claim_until>now())))
      OR EXISTS (SELECT 1 FROM orders o WHERE o.account_id=$3 AND $2 IN (o.preview_url,o.material_url))
      OR (a.purpose='course' AND ($4 OR EXISTS (
        SELECT 1 FROM course_versions v
        WHERE ($3 IS NOT NULL AND $2 IN (v.content->>'tutorial_url',v.content->>'practice_url',v.content->>'model_url',v.content->>'rubric_url'))
          OR EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(v.content->'slides','[]'::jsonb)) slide WHERE slide->>'image'=$2))))
    )`, [id, path, actor?.id ?? null, actor?.role === "admin"]);
  if (!asset) return missing();
  const query = new URL(request.url).searchParams;
  const download = /\.(zip|blend)$/.test(filename) || query.get("download") === "1";
  const preview = !download && query.get("preview") === "1" && filename === "file.mp4"
    && asset.purpose === "task" && asset.content_type === "video/mp4";
  const variant = preview ? await localPreview(asset.attachment_key) : undefined;
  // Pin the original URL for all range requests while a preview is being encoded.
  if (preview && !variant) return new Response(null, {
    status: 307, headers: { Location: path, "Cache-Control": "private, no-store" },
  });
  const size = variant?.size ?? asset.size_bytes;
  const header = request.headers.get("range");
  const range = header ? requestedRange(header, size) : undefined;
  if (header && !range) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  const stream = await loadAttachment(variant?.key ?? asset.attachment_key, range).catch(error => {
    if (error?.code === "ENOENT" || error?.name === "NoSuchKey") return null;
    throw error;
  });
  if (!stream) return missing();
  const encoded = encodeURIComponent(asset.name).replace(/['()*]/g, c => "%" + c.charCodeAt(0).toString(16));
  const headers = new Headers({
    "Content-Type": asset.content_type,
    "Content-Disposition": (download ? "attachment" : "inline") + "; filename*=UTF-8''" + encoded,
    "Content-Length": String(range ? range.end - range.start + 1 : size),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox; default-src 'none'",
  });
  if (range) headers.set("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
  return new Response(stream, { status: range ? 206 : 200, headers });
}
