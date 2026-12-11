import Link from "next/link";
import { pendingReviewNeighbors, reviewItemLink, type QueueType } from "@/lib/admin-review";

export async function PendingReviewNav({ kind, id }: { kind: QueueType; id: string }) {
  const neighbors = await pendingReviewNeighbors(kind, id);
  if (!neighbors?.previous && !neighbors?.next) return null;
  return <nav className="actions" aria-label="同类待审核记录">
    {neighbors.previous && <Link className="button secondary" href={reviewItemLink(kind, neighbors.previous)}>上一笔待审核</Link>}
    {neighbors.next && <Link className="button secondary" href={reviewItemLink(kind, neighbors.next)}>下一笔待审核</Link>}
  </nav>;
}
