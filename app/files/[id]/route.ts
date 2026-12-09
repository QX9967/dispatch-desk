import { currentAccount } from "@/lib/auth";
import { db, first } from "@/lib/db";
import { uuid } from "@/lib/input";
import { loadAttachment } from "@/lib/storage";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const [account, { id }] = await Promise.all([currentAccount(), params]);
  const missing = () => new Response("附件不存在", { status: 404 });
  if (!account || !uuid(id)) return missing();
  const row = await first<{ attachment_key: string; attachment_name: string }>(await db(),
    "SELECT attachment_key,attachment_name FROM submissions WHERE id=$1 AND (account_id=$2 OR $3) AND attachment_key IS NOT NULL",
    [id, account.id, account.role === "admin"]);
  if (!row || !uuid(row.attachment_key)) return missing();
  const bytes = await loadAttachment(row.attachment_key);
  const name = encodeURIComponent(row.attachment_name).replace(/['()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16));
  return new Response(Uint8Array.from(bytes), { headers: {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": `attachment; filename*=UTF-8''${name}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
