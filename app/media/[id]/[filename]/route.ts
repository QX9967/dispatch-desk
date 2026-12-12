import { currentAccount } from "@/lib/auth";
import { db, first } from "@/lib/db";
import { uuid } from "@/lib/input";
import { canStaff } from "@/lib/platform-access";
import { requestedRange } from "@/lib/media-range";
import { loadAttachment } from "@/lib/storage";

export async function GET(request: Request, { params }: { params: Promise<{ id: string; filename: string }> }) {
  const [actor, { id, filename }] = await Promise.all([currentAccount(), params]);
  const missing = () => new Response("附件不存在", { status: 404 });
  if (!uuid(id) || !/^file\.(mp4|zip|blend|pdf|png|jpg|jpeg|webp)$/.test(filename)) return missing();
  const path = `/media/${id}/${filename}`;
  const asset = await first<{ attachment_key: string; name: string; content_type: string; size_bytes: number }>(await db(), `
    SELECT a.* FROM platform_assets a WHERE a.id=$1 AND (
      (a.purpose='task' AND $4)
      OR EXISTS (SELECT 1 FROM tasks t WHERE t.preview_url=$2 AND ( $4 OR (t.active AND NOT t.is_draft AND t.claim_until>now())))
      OR EXISTS (SELECT 1 FROM orders o WHERE o.account_id=$3 AND $2 IN (o.preview_url,o.material_url))
      OR (a.purpose='course' AND ($5 OR EXISTS (
        SELECT 1 FROM course_versions v
        WHERE ($3 IS NOT NULL AND $2 IN (v.content->>'tutorial_url',v.content->>'practice_url',v.content->>'model_url',v.content->>'rubric_url'))
          OR EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(v.content->'slides','[]'::jsonb)) slide WHERE slide->>'image'=$2))))
    )`, [id, path, actor?.id ?? null, Boolean(canStaff(actor,"tasks") || canStaff(actor,"review")), Boolean(canStaff(actor,"course"))]);
  if (!asset) return missing();
  const header = request.headers.get("range");
  const range = header ? requestedRange(header, asset.size_bytes) : undefined;
  if (header && !range) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${asset.size_bytes}` } });
  const stream = await loadAttachment(asset.attachment_key, range).catch(error => {
    if (error?.code === "ENOENT" || error?.name === "NoSuchKey") return null;
    throw error;
  });
  if (!stream) return missing();
  const encoded = encodeURIComponent(asset.name).replace(/['()*]/g, c => "%" + c.charCodeAt(0).toString(16));
  const download = /\.(zip|blend)$/.test(filename) || new URL(request.url).searchParams.get("download") === "1";
  const headers = new Headers({
    "Content-Type": asset.content_type,
    "Content-Disposition": (download ? "attachment" : "inline") + "; filename*=UTF-8''" + encoded,
    "Content-Length": String(range ? range.end - range.start + 1 : asset.size_bytes),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox; default-src 'none'",
  });
  if (range) headers.set("Content-Range", `bytes ${range.start}-${range.end}/${asset.size_bytes}`);
  return new Response(stream, { status: range ? 206 : 200, headers });
}
