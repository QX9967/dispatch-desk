import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { Pool } from "pg";
import nodemailer from "nodemailer";

const subjects = {
  unclaimed: "任务已到领取截止时间，仍无人领取",
  delivery: "任务成果待审核",
  training: "培训试做待审核",
  materials: "素材异常待复核",
  appeal: "交付申诉待复核",
  support: "新工单待处理",
  feedback: "新功能反馈待处理",
};
const retrySeconds = [30, 120, 600, 1800, 3600, 10800, 21600];
const time = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", dateStyle: "short", timeStyle: "medium" });

export function mailSettings(env) {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass, APP_PUBLIC_URL: url } = env;
  const port = Number(env.SMTP_PORT || 465);
  if (!host || !user || !pass || !Number.isInteger(port) || port < 1 || port > 65535 || !url) {
    throw new Error("Missing or invalid mail configuration");
  }
  const site = new URL(url);
  if (site.protocol !== "https:" || site.username || site.password) throw new Error("Invalid APP_PUBLIC_URL");
  return {
    base: site.origin, from: { name: "数渡", address: user }, debug: env.SMTP_DEBUG === "true",
    transport: {
      host, port, secure: true, auth: { user, pass },
      tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
      connectionTimeout: 12000, greetingTimeout: 10000, socketTimeout: 25000,
      disableFileAccess: true, disableUrlAccess: true,
    },
  };
}

export function compose(job, settings) {
  const { kind, target_id: target, created_at: created } = job;
  const ticket = kind === "support" || kind === "feedback";
  const unclaimed = kind === "unclaimed";
  const path = unclaimed ? "/admin?view=tasks&item=" + target : ticket ? "/admin?view=support&item=" + target
    : kind === "materials" ? "/admin?view=materials&item=" + target
    : "/admin/review/" + target + "?source=" + kind;
  const ref = ticket ? "工单编号 TK-" : kind === "training" ? "成员编号 " : kind === "materials" ? "申请编号 " : "领取编号 ";
  const number = unclaimed ? "任务编号 WM–" + job.task_number : ref + target.slice(0, 8).toUpperCase();
  const title = subjects[kind];
  if (!title) throw new Error("Unknown notification");
  return {
    from: settings.from, to: job.recipient,
    messageId: "<" + job.id + "@" + new URL(settings.base).hostname + ">",
    subject: "【数渡】" + title + " · " + number,
    text: [title, number, (unclaimed ? "领取截止 " : "提交时间 ") + time.format(unclaimed ? job.claim_until : created) + "（北京时间）", "",
      "请使用管理员账号打开以下页面查看详情并处理。", new URL(path, settings.base).href,
      "", "本邮件由数渡系统自动发送。若已处理，可忽略本次提醒。"].join("\n"),
  };
}

function diagnostic(error) {
  // Do not log SMTP transcripts, addresses, credentials or user content.
  const code = String(error?.code || "");
  return (/^[A-Z0-9_]{1,32}$/.test(code) ? code : "MAIL_ERROR") +
    (Number.isInteger(error?.responseCode) ? "-" + error.responseCode : "");
}

export async function deliverOne(db, smtp, settings) {
  // Lease the row atomically. A crashed worker leaves it available for retry.
  const { rows: [job] } = await db.query(`UPDATE operations_mail SET
    attempts=attempts+1,next_attempt_at=now()+interval '3 minutes'
    WHERE id=(SELECT id FROM operations_mail
      WHERE sent_at IS NULL AND failed_at IS NULL AND next_attempt_at<=now()
      ORDER BY next_attempt_at,id LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING *`);
  if (!job) return false;
  try {
    if (job.kind === "unclaimed") {
      const { rows: [task] } = await db.query(`SELECT claim_until,coalesce(display_number,upper(left(id::text,8))) AS number
        FROM tasks t WHERE t.id=$1 AND active AND NOT is_draft AND claim_until<=now()
          AND NOT EXISTS (SELECT 1 FROM orders WHERE task_id=t.id)
          AND EXISTS (SELECT 1 FROM operations_mail WHERE id=$2)`, [job.target_id,job.id]);
      if (!task) {
        await db.query("DELETE FROM operations_mail WHERE id=$1", [job.id]);
        return true;
      }
      job.task_number = task.number;
      job.claim_until = task.claim_until;
    }
    const outcome = await smtp.sendMail(compose(job, settings));
    if (!outcome.accepted?.length) throw new Error("Recipient rejected");
  } catch (error) {
    const code = diagnostic(error);
    const wait = retrySeconds[job.attempts - 1];
    await db.query(`UPDATE operations_mail SET last_error=$2,
      next_attempt_at=now()+$3::integer*interval '1 second',
      failed_at=CASE WHEN $3::integer=0 THEN now() END
      WHERE id=$1 AND attempts=$4 AND sent_at IS NULL`, [job.id, code, wait ?? 0, job.attempts]);
    console.error("mail", job.id, job.kind, code, wait ? "retry" : "failed");
    return true;
  }
  await db.query("UPDATE operations_mail SET sent_at=now(),last_error=NULL,failed_at=NULL WHERE id=$1", [job.id]);
  if (settings.debug) console.log("mail", job.id, job.kind, "accepted", job.attempts);
  return true;
}

async function main() {
  const settings = mailSettings(process.env);
  const smtp = nodemailer.createTransport(settings.transport);
  if (process.argv[2] === "--verify") {
    await smtp.verify();
    console.log("SMTP login verified");
    return;
  }
  if (!process.env.DATABASE_URL) throw new Error("Missing DATABASE_URL");
  const db = new Pool({ connectionString: process.env.DATABASE_URL, max: 2, connectionTimeoutMillis: 5000 });
  db.on("error", error => console.error("mail database", diagnostic(error)));
  let running = true;
  process.on("SIGTERM", () => { running = false; });
  process.on("SIGINT", () => { running = false; });
  let cleanup = 0;
  try {
    while (running) {
      if (Date.now() >= cleanup) {
        await db.query("DELETE FROM operations_mail WHERE sent_at < now()-interval '30 days'");
        cleanup = Date.now() + 86400000;
      }
      if (!await deliverOne(db, smtp, settings)) await delay(5000);
    }
  } finally {
    await db.end();
    smtp.close();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(error => {
    console.error("Mail worker stopped", diagnostic(error));
    process.exitCode = 1;
  });
}
