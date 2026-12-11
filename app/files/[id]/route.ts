import { currentAccount } from "@/lib/auth";
import { db, first } from "@/lib/db";
import { uuid } from "@/lib/input";
import { loadAttachment } from "@/lib/storage";

const screenshotTypes: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
};

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const [account, { id }] = await Promise.all([currentAccount(), params]);
  const missing = () => new Response("附件不存在", { status: 404 });
  if (!account || !uuid(id)) return missing();
  const args = new URL(request.url).searchParams;
  const isTicket = args.get("support") === "1";
  const row = await first<{ attachment_key: string; attachment_name: string; screenshot: boolean; image_type: string | null }>(await db(),
    isTicket ? `SELECT attachment_key,attachment_name,true AS screenshot,image_type FROM support_tickets WHERE id=$1 AND (account_id=$2 OR $3)` :
    `SELECT attachment_key,attachment_name,false AS screenshot,NULL::text AS image_type
    FROM submissions WHERE id=$1 AND (account_id=$2 OR $3) AND attachment_key IS NOT NULL
    UNION ALL
    SELECT r.attachment_key,r.attachment_name,true AS screenshot,NULL::text AS image_type FROM material_reports r JOIN orders o ON o.id=r.order_id
    WHERE r.id=$1 AND (o.account_id=$2 OR $3) AND r.attachment_key IS NOT NULL`,
    [id, account.id, account.role === "admin"]);
  if (!row || !uuid(row.attachment_key)) return missing();
  const format = row.attachment_name.split(".").at(-1)?.toLowerCase() ?? "";
  const contentType = row.screenshot && args.get("preview") === "1" ? row.image_type ?? screenshotTypes[format] : undefined;
  const file = await loadAttachment(row.attachment_key).catch(error => {
    if (error?.code === "ENOENT" || error?.name === "NoSuchKey") return null;
    throw error;
  });
  if (!file) return missing();
  const name = encodeURIComponent(row.attachment_name).replace(/['()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16));
  return new Response(file, { headers: {
    "Content-Type": contentType ?? "application/octet-stream",
    "Content-Disposition": `${contentType ? "inline" : "attachment"}; filename*=UTF-8''${name}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox; default-src 'none'",
  } });
}
