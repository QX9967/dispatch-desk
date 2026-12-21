import { currentAccount } from "@/lib/auth";
import { db, first } from "@/lib/db";
import { uuid } from "@/lib/input";
import { requestedRange } from "@/lib/media-range";
import { attachmentBytes, loadAttachment } from "@/lib/storage";

const screenshotTypes: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
};

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const [account, { id }] = await Promise.all([currentAccount(), params]);
  const missing = () => new Response("附件不存在", { status: 404 });
  if (!account || account.role === "customer" || !uuid(id)) return missing();
  const args = new URL(request.url).searchParams;
  const isTicket = args.get("support") === "1";
  const row = await first<{ attachment_key: string; attachment_name: string; screenshot: boolean; image_type: string | null }>(await db(),
    args.get("review") === "1" ? `SELECT r.attachment_key::text, 'review-' || r.position || '.' || split_part(r.image_type,'/',2) AS attachment_name,
      true AS screenshot, r.image_type FROM review_screenshots r JOIN submissions s ON s.id=r.submission_id
      WHERE r.id=$1 AND (s.account_id=$2 OR $3)` :
    isTicket ? `SELECT attachment_key,attachment_name,true AS screenshot,image_type FROM support_tickets
    WHERE id=$1 AND (account_id=$2 OR $3) AND attachment_key IS NOT NULL` :
    `SELECT attachment_key,attachment_name,false AS screenshot,NULL::text AS image_type
    FROM submissions WHERE id=$1 AND (account_id=$2 OR $3) AND attachment_key IS NOT NULL
    UNION ALL
    SELECT r.attachment_key,r.attachment_name,true AS screenshot,NULL::text AS image_type FROM material_reports r JOIN orders o ON o.id=r.order_id
    WHERE r.id=$1 AND (o.account_id=$2 OR $3) AND r.attachment_key IS NOT NULL`,
    [id, account.id, account.role === "admin"]);
  if (!row || !uuid(row.attachment_key)) return missing();
  const format = row.attachment_name.split(".").at(-1)?.toLowerCase() ?? "";
  const preview = args.get("preview") === "1";
  const video = preview && !row.screenshot && ["mp4","webm","ogv"].includes(format);
  const unavailable = (error: { code?: string; name?: string }) => {
    if (error?.code === "ENOENT" || error?.name === "NotFound" || error?.name === "NoSuchKey") return undefined;
    throw error;
  };
  const size = video ? await attachmentBytes(row.attachment_key).catch(unavailable) : undefined;
  if (video && size === undefined) return missing();
  const contentType = video ? "video/" + (format === "ogv" ? "ogg" : format) :
    row.screenshot && preview ? row.image_type ?? screenshotTypes[format] : undefined;
  const requested = video ? request.headers.get("range") : null;
  const range = requested && size !== undefined ? requestedRange(requested,size) : undefined;
  if (requested && !range) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  const file = await loadAttachment(row.attachment_key,range).catch(unavailable);
  if (!file) return missing();
  const name = encodeURIComponent(row.attachment_name).replace(/['()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16));
  const headers = new Headers({
    "Content-Type": contentType ?? "application/octet-stream",
    "Content-Disposition": `${contentType ? "inline" : "attachment"}; filename*=UTF-8''${name}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox; default-src 'none'",
  });
  if (size !== undefined) {
    headers.set("Accept-Ranges","bytes");
    headers.set("Content-Length",String(range ? range.end-range.start+1 : size));
    if (range) headers.set("Content-Range",`bytes ${range.start}-${range.end}/${size}`);
  }
  return new Response(file,{headers,status:range ? 206 : 200});
}
