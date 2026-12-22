import { currentAccount } from "@/lib/auth";
import { db, first } from "@/lib/db";
import { uuid } from "@/lib/input";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const missing = () => new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  if (!uuid(id) || (await currentAccount())?.role !== "admin") return missing();
  const image = await first<{ image_jpeg: Uint8Array }>(await db(),
    "SELECT image_jpeg FROM asset_review_findings WHERE id=$1", [id]);
  if (!image) return missing();
  return new Response(new Uint8Array(image.image_jpeg), { headers: {
    "Content-Type": "image/jpeg",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox; default-src 'none'",
  } });
}
