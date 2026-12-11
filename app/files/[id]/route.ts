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
  const row = await first<{ attachment_key: string; attachment_name: string; screenshot: boolean }>(await db(),
    `SELECT attachment_key,attachment_name,false AS screenshot FROM submissions WHERE id=$1 AND (account_id=$2 OR $3) AND attachment_key IS NOT NULL
    UNION ALL
    SELECT r.attachment_key,r.attachment_name,true AS screenshot FROM material_reports r JOIN orders o ON o.id=r.order_id
    WHERE r.id=$1 AND (o.account_id=$2 OR $3) AND r.attachment_key IS NOT NULL`,
    [id, account.id, account.role === "admin"]);
  if (!row || !uuid(row.attachment_key)) return missing();
  const format = row.attachment_name.split(".").at(-1)?.toLowerCase() ?? "";
  const contentType = row.screenshot && new URL(request.url).searchParams.get("preview") === "1" ? screenshotTypes[format] : undefined;
  const file = await loadAttachment(row.attachment_key);
  const name = encodeURIComponent(row.attachment_name).replace(/['()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16));
  return new Response(file, { headers: {
    "Content-Type": contentType ?? "application/octet-stream",
    "Content-Disposition": `${contentType ? "inline" : "attachment"}; filename*=UTF-8''${name}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox; default-src 'none'",
  } });
}
