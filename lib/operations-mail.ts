import { randomUUID } from "node:crypto";
import type { Sql } from "./db";

type Notice =
  | { kind: "training" | "delivery"; submissionId: string; targetId: string }
  | { kind: "appeal" | "materials" | "support" | "feedback"; targetId: string };

export function recipients(raw: string) {
  const result = new Set<string>();
  for (const item of raw.split(/[,;，；\s]+/)) {
    if (!item) continue;
    if (item.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(item)) {
      console.error("Invalid address in OPS_MAIL_TO");
      continue;
    }
    result.add(item.toLowerCase());
  }
  return [...result];
}

// Called inside the business transaction. Only committed submissions reach SMTP.
export async function enqueueNotice(tx: Sql, notice: Notice, to = process.env.OPS_MAIL_TO) {
  if (!to) return;
  const addresses = recipients(to);
  if (!addresses.length) return;
  const eventId = "submissionId" in notice ? notice.submissionId :
    notice.kind === "appeal" ? randomUUID() : notice.targetId;
  await tx.query(`INSERT INTO operations_mail(kind,event_id,target_id,recipient)
    SELECT $1,$2,$3,address FROM unnest($4::text[]) AS address
    ON CONFLICT (kind,event_id,recipient) DO NOTHING`,
    [notice.kind, eventId, notice.targetId, addresses]);
}

// A completed item should not generate a delayed reminder after an SMTP outage.
export async function finishNotices(tx: Sql, target: string, ...kinds: Notice["kind"][]) {
  await tx.query(`DELETE FROM operations_mail
    WHERE target_id=$1 AND kind=ANY($2::text[]) AND sent_at IS NULL`, [target, kinds]);
}
