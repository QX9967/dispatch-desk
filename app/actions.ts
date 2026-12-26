"use server";

import { enqueueNotice, finishNotices, scheduleUnclaimed } from "@/lib/operations-mail";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { authenticate, clearSession, currentAccount, loginDestination, requireAccount, requireAdmin } from "@/lib/auth";
import { run, type Result } from "@/lib/action-result";
import { db, first, type Sql } from "@/lib/db";
import { attachment, createTaskPreview, saveAttachment } from "@/lib/storage";
import { cents, field, id, InputError, integer, passwordField, shanghaiDate, usernameField, uuid } from "@/lib/input";
import { claimDurationIssue, recoverExpiredOrders, workerLevel } from "@/lib/workbench";
import { assetFiles, discardUnstoredAssets, storeAssets } from "@/lib/platform-assets";
import { auditPlatform } from "@/lib/platform-audit";
import { liveCourse } from "@/lib/platform-course";
import { activeReferral, learningPath, registrationPath } from "@/lib/recruiting";
import { trainingScoreFields, trainingPassMark } from "@/lib/training-scores";
import { archiveIssue, archiveError } from "@/lib/delivery-archive";
import { rememberReview } from "@/lib/review-reversal";
import { reviewDestination, saveDecisionSheet } from "@/lib/review-session";
import { reviewWithScreenshots } from "@/lib/review-screenshots";
import { dateTime } from "@/lib/records";
import { applyOrderDecision, isOrderDecision, lockClaimMember } from "@/lib/order-decision";
import { taskSeconds, videoDurationMs } from "@/lib/task-video";
import { taskEligibleTiers, taskPrice, taskSettlement, taskTiers, type TaskTerms, type TaskTier } from "@/lib/task-terms";

export type { Result } from "@/lib/action-result";
const worker = () => requireAccount(["worker"]);

export async function signIn(_: Result, data: FormData) {
  return run(async () => {
    if (data.get("mode") !== "register") return loginDestination(data);
    if (await currentAccount()) throw new InputError("请先退出当前账号再注册");
    const password = passwordField(data, "register");
    if (data.get("confirmation") !== password) throw new InputError("两次输入的密码不一致");
    const referral = data.get("referral");
    const { id } = await authenticate(usernameField(data), password, true, referral);
    return referral ? learningPath(id) : "/?view=training";
  });
}

export async function signOut() {
  await clearSession();
  redirect("/");
}

export async function switchForRegistration(_: Result, data: FormData) {
  return run(async () => {
    const referral = data.get("referral");
    if (!uuid(referral) || !await activeReferral(referral)) throw new InputError("这条招募链接已停用或无效");
    await clearSession();
    return registrationPath(referral);
  });
}

async function recordSubmission(tx: Sql, data: FormData, account: string, order: string | null) {
  const file = attachment(data);
  const note = field(data, "worker_note", "交付说明", 500, true);
  if (!file || data.getAll("file").length !== 1) throw new InputError(archiveError);
  const issue = await archiveIssue(file);
  if (issue) throw new InputError(issue);
  let version = null;
  if (order === null) {
    const selected = data.has("course_version") ? integer(data,"course_version","课程版本",1,99999999) : null;
    version = selected ?? (await liveCourse(tx))?.version ?? null;
    if (selected && !await first(tx,"SELECT version FROM course_versions WHERE version=$1",[selected])) {
      throw new InputError("课程版本不存在，请刷新课程后提交");
    }
  }
  const key = await saveAttachment(file);
  const inserted = await first<{ id: string }>(tx, "INSERT INTO submissions(account_id,order_id,attachment_key,attachment_name,worker_note,course_version) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",
    [account, order, key, file.name, note || null, version]);
  if (!inserted) throw new Error("Missing submission");
  await enqueueNotice(tx, { kind: order ? "delivery" : "training", submissionId: inserted.id, targetId: order ?? account });
}

export async function startTraining() {
  const account = await worker();
  await (await db()).query(`UPDATE recruiting_referrals SET learning_started_at=clock_timestamp()
    WHERE account_id=$1 AND learning_started_at IS NULL`, [account.id]);
}

export async function submitTraining(_: Result, data: FormData) {
  return run(async () => {
    const account = await worker();
    await (await db()).transaction(async (tx) => {
      await tx.query("SELECT id FROM accounts WHERE id=$1 FOR UPDATE", [account.id]);
      const row = await first<{ status: string }>(tx, "SELECT status FROM training WHERE account_id=$1", [account.id]);
      if (row && row.status !== "rework") throw new InputError("当前试做无需再次提交");
      await tx.query(`UPDATE recruiting_referrals SET learning_started_at=now()
        WHERE account_id=$1 AND learning_started_at IS NULL`, [account.id]);
      await recordSubmission(tx, data, account.id, null);
      await tx.query(`INSERT INTO training(account_id,status) VALUES($1,'pending')
        ON CONFLICT(account_id) DO UPDATE SET status='pending',
        first_submitted_at=CASE WHEN training.rework_until<now() THEN 'infinity'::timestamptz ELSE coalesce(training.first_submitted_at,now()) END`, [account.id]);
    });
    return data.get("learning") === "yes" ? learningPath(account.id) + "?done=submitted" : "/?view=training&done=submitted";
  });
}

export async function reviewTraining(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const accountId = id(data);
    const decision = data.get("decision");
    if (!["basic", "pro", "revise", "invalid"].includes(String(decision))) throw new InputError("请选择审核结果");
    const approved = decision === "basic" || decision === "pro";
    await reviewWithScreenshots(data, decision, async (tx) => {
      await tx.query("SELECT id FROM accounts WHERE id=$1 FOR UPDATE", [accountId]);
      const training = await first<{ status: string }>(tx, "SELECT status FROM training WHERE account_id=$1", [accountId]);
      if (training?.status !== "pending") throw new InputError("这份试做已经处理");
      const latest = await first<{ id: string; reviewed_at:Date|null }>(tx, "SELECT id,reviewed_at FROM submissions WHERE account_id=$1 AND order_id IS NULL ORDER BY created_at DESC,id DESC LIMIT 1", [accountId]);
      if (!latest) throw new InputError("试做材料不存在");
      if (latest.reviewed_at || data.get("submission") !== latest.id) throw new InputError("提交版本已更新，请重新打开审核记录");
      const referred = Boolean(await first(tx, "SELECT 1 FROM recruiting_referrals WHERE account_id=$1", [accountId]));
      const note = field(data, "note", "审核意见", 1000, approved && !referred);
      const scores = referred && decision !== "invalid" ?
        trainingScoreFields.map(({ name, label, max }) => integer(data, name, label, 0, max)) : null;
      if (approved && scores && scores.reduce((total, score) => total + score, 0) < trainingPassMark) {
        throw new InputError(`总分须达到 ${trainingPassMark} 分才能通过培训`);
      }
      await rememberReview(tx,latest.id,String(decision),data);
      await tx.query(`UPDATE submissions SET review_note=$1,reviewed_by=$2,reviewed_at=now(),training_scores=$4,training_decision=$5
        WHERE id=$3`, [note || null, actor.id, latest.id, scores, decision]);
      await saveDecisionSheet(tx,actor.id,latest.id,data,String(decision));
      await finishNotices(tx, accountId, "training");
      await auditPlatform(tx,actor.id,approved ? "通过新人试做" : "打回新人试做",accountId,note);
      if (approved) {
        await tx.query("UPDATE accounts SET tier=$1 WHERE id=$2", [decision, accountId]);
        await tx.query("UPDATE training SET status='approved' WHERE account_id=$1", [accountId]);
        await tx.query("UPDATE recruiting_referrals SET approved_at=clock_timestamp() WHERE account_id=$1 AND approved_at IS NULL", [accountId]);
        await tx.query(`INSERT INTO payouts(account_id,amount_cents)
          SELECT a.id,a.bonus_cents FROM accounts a JOIN training t ON t.account_id=a.id
          WHERE a.id=$1 AND a.bonus_cents>0 AND t.first_submitted_at<=a.bonus_until ON CONFLICT DO NOTHING`, [accountId]);
      } else {
        await tx.query(`UPDATE training SET status='rework',rework_until=now()+interval '48 hours',
          first_submitted_at=CASE WHEN $2 AND first_submitted_at=(SELECT created_at FROM submissions WHERE id=$3)
          THEN NULL ELSE first_submitted_at END WHERE account_id=$1`, [accountId, decision === "invalid", latest.id]);
      }
      return latest.id;
    });
    return reviewDestination(await db(),actor.id,data,`/admin/review/${accountId}?source=training&done=reviewed`);
  });
}

export async function updateSettings(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAccount(["admin"]);
    const values = [field(data,"support_wechat","客服微信",100,true) || null,
      cents(data,"bonus","奖励金额") ?? 0, integer(data,"hours","活动时长",1,720)];
    await (await db()).transaction(async tx => {
      await tx.query("UPDATE settings SET support_wechat=$1,bonus_cents=$2,bonus_hours=$3 WHERE id=1", values);
      await auditPlatform(tx,actor.id,"更新客服与新人奖励","平台设置");
    });
    return "/admin?view=settings&tab=rules&done=settings-saved";
  });
}

export async function saveTask(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const taskId = data.has("id") ? id(data) : null;
    const selectedOrder = data.get("customer_order_id");
    if (selectedOrder && !uuid(selectedOrder)) throw new InputError("请选择有效的委托方订单");
    const intent = data.get("intent");
    const tiers = (Object.keys(taskTiers) as TaskTier[]).filter(tier => data.getAll("eligible_tiers").includes(tier));
    if (intent !== "draft" && !tiers.length) throw new InputError("发布前至少选择一种领取资格");
    const title = field(data,"title","任务标题",100);
    const requirements = field(data,"requirements","任务要求",3000);
    const capacity = integer(data,"capacity","名额",1,10000);
    const deliveryHours = integer(data,"delivery_hours","交付时限",1,720);
    const assets = assetFiles(data,[["task_video",["mp4"]],["task_archive",["zip"]]]);
    const video = assets.get("task_video");
    const uploadedMs = video ? await videoDurationMs(video.file).catch(error => {
      throw new InputError(error instanceof RangeError ? "原片文件不完整，请重新上传。" : error.message);
    }) : null;
    const sql = await db();
    const stored: string[] = [];
    const result = await sql.transaction(async tx => {
      const current = taskId ? await first<TaskTerms & { customer_order_id: string | null; is_draft: boolean; active: boolean; preview_url: string | null; material_url: string | null; video_duration_ms: number | null; claim_until: Date; claim_hours: number; capacity: number }>(tx,
        "SELECT * FROM tasks WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",[taskId]) : undefined;
      if (taskId && !current) throw new InputError("任务不存在");
      const previousOrder = current?.customer_order_id ?? null;
      const customerOrder = selectedOrder === null ? previousOrder : selectedOrder || null;
      if (taskId && selectedOrder !== null && (data.get("previous_order_id") || null) !== previousOrder) {
        throw new InputError("任务关联的订单已变更，请刷新后重试");
      }
      if (previousOrder !== customerOrder) {
        const affected = await tx.query<{ id: string; customer_id: string }>(
          "SELECT id,customer_id FROM customer_orders WHERE id IN ($1,$2) ORDER BY id FOR UPDATE", [previousOrder, customerOrder]);
        if (customerOrder && !affected.rows.some(row => row.id === customerOrder && row.customer_id === data.get("customer_id"))) {
          throw new InputError("找不到订单或委托方已变更，请刷新后重试");
        }
      }
      if (intent === "draft" && current && !current.is_draft) throw new InputError("已发布的任务请通过下架处理");
      const draft = (!current || current.is_draft) && intent === "draft";
      const active = !draft && (!current || current.is_draft || current.active);
      const published = current && !current.is_draft;
      const claimHours = published ? current.claim_hours : integer(data, "claim_hours", "领取时限", 1, 720);
      const editedClaim = published ? shanghaiDate(data,"claim_until","领取截止") : null;
      // Editing the title should not truncate seconds or replace an existing reminder.
      const unchanged = current && editedClaim && Date.parse(editedClaim) === Math.floor(+new Date(current.claim_until) / 60000) * 60000;
      const videoMs = uploadedMs ?? current?.video_duration_ms ?? null;
      const duration = videoMs ? taskSeconds(videoMs) : current?.duration_seconds ?? null;
      if (editedClaim && !unchanged && Date.parse(editedClaim) <= Date.now()) {
        throw new InputError("领取截止须晚于当前时间");
      }
      if (taskId) {
        const used = await first<{ count: number }>(tx, "SELECT count(*)::int AS count FROM orders WHERE task_id=$1 AND status NOT IN ('cancelled','expired')",[taskId]);
        if (used && used.count > capacity && current?.capacity !== capacity) throw new InputError("名额不能少于已领取数量");
      }
      if (!draft && (!duration || (!video && !current?.preview_url) || (!assets.has("task_archive") && !current?.material_url))) {
        throw new InputError("发布前请上传原片 MP4 和任务素材 ZIP");
      }
      const files = await storeAssets(tx,assets,"task",stored);
      const materialUrl = files.get("task_archive") ?? current?.material_url ?? null;
      const previewUrl = files.get("task_video") ?? current?.preview_url ?? null;
      const claim = unchanged ? new Date(current.claim_until).toISOString() :
        editedClaim ?? new Date(Date.now() + claimHours * 3600000).toISOString();
      const due = new Date(Date.parse(claim) + deliveryHours * 3600000).toISOString();
      const values = [taskId,title,requirements,materialUrl,capacity,claim,due,duration,previewUrl,active,draft,tiers,customerOrder,claimHours,deliveryHours,videoMs];
      const saved = await first<{ id: string }>(tx, taskId ? `UPDATE tasks SET title=$2,requirements=$3,material_url=$4,
        basic_cents=NULL,pro_cents=NULL,capacity=$5,claim_until=$6,due_at=$7,duration_seconds=$8,preview_url=$9,
        active=$10,is_draft=$11,settlement_mode='points',eligible_tiers=$12,customer_order_id=$13,claim_hours=$14,delivery_hours=$15,video_duration_ms=$16
        WHERE id=$1 RETURNING id` : `INSERT INTO tasks(id,title,requirements,material_url,capacity,claim_until,due_at,duration_seconds,
        preview_url,active,is_draft,settlement_mode,eligible_tiers,customer_order_id,claim_hours,delivery_hours,video_duration_ms)
        VALUES(coalesce($1::uuid,gen_random_uuid()),$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'points',$12,$13,$14,$15,$16) RETURNING id`, values);
      if (!saved) throw new InputError("任务不存在");
      if (!unchanged && !draft) await scheduleUnclaimed(tx, saved.id);
      if (previousOrder !== customerOrder) {
        await tx.query("UPDATE customer_orders SET updated_at=clock_timestamp() WHERE id IN ($1,$2)", [previousOrder, customerOrder]);
        if (previousOrder) await auditPlatform(tx,actor.id,"解除任务关联",previousOrder,saved.id);
        if (customerOrder) await auditPlatform(tx,actor.id,"关联制作任务",customerOrder,saved.id);
      }
      await auditPlatform(tx,actor.id,draft ? "保存任务草稿" : !current || current.is_draft ? "发布任务" : "更新任务",saved.id,title);
      return saved.id;
    }).catch(async error => {
      await discardUnstoredAssets(sql,stored);
      throw error;
    });
    if (video && process.env.TASK_PREVIEW_FFMPEG) after(async () => {
      try {
        const asset = await first<{ attachment_key: string }>(sql, `
          SELECT attachment_key FROM platform_assets
          WHERE attachment_key=ANY($1::uuid[]) AND content_type='video/mp4' AND purpose='task'`, [stored]);
        if (asset) await createTaskPreview(asset.attachment_key);
      } catch (error) {
        console.error("Task preview generation failed", result, error);
      }
    });
    return "/admin?view=tasks&item=" + result + "&done=saved";
  });
}

export async function setTaskAvailability(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const task = id(data);
    const enable = data.get("enable") === "yes";
    await (await db()).transaction(async tx => {
      const row = await first<{ title: string }>(tx,`UPDATE tasks SET active=$1
        WHERE id=$2 AND deleted_at IS NULL AND NOT is_draft AND (NOT $1 OR claim_until>now()) RETURNING title`,[enable,task]);
      if (!row) throw new InputError("任务不存在、尚未发布或领取已截止");
      await scheduleUnclaimed(tx, task);
      await auditPlatform(tx,actor.id,enable ? "上架任务" : "下架任务",task,row.title);
    });
    return "/admin?view=tasks&item=" + task + "&done=saved";
  });
}

export async function manageTaskDeletion(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const operation = data.get("operation");
    if (operation !== "delete" && operation !== "restore" && operation !== "delete-draft") throw new InputError("无效操作");
    const ids = [...new Set(data.getAll("id"))];
    if (!ids.length || ids.length > 40 || !ids.every(uuid)) throw new InputError("请从当前页选择需要处理的任务");
    const restore = operation === "restore";
    await (await db()).transaction(async tx => {
      const { rows } = await tx.query<{ id: string; title: string }>(`
        SELECT id,title FROM tasks WHERE id=ANY($1::uuid[]) AND (deleted_at IS NOT NULL)=$2
          AND (NOT $3 OR is_draft) ORDER BY id FOR UPDATE`, [ids,restore,operation === "delete-draft"]);
      if (rows.length !== ids.length) throw new InputError("任务状态已变更，本次未处理任何任务，请刷新后重试");
      await tx.query(`UPDATE tasks SET active=false,deleted_at=CASE WHEN $2 THEN NULL ELSE now() END
        WHERE id=ANY($1::uuid[])`, [ids,restore]);
      for (const row of rows) {
        if (!restore) await finishNotices(tx,row.id,"unclaimed");
        await auditPlatform(tx,actor.id,restore ? "恢复任务" : "软删除任务",row.id,row.title);
      }
    });
    return "/admin?view=tasks&done=" + (restore ? "tasks-restored" : "tasks-deleted");
  });
}

export async function claimTask(_: Result, data: FormData) {
  return run(async () => {
    const account = await worker();
    const task = id(data);
    await recoverExpiredOrders();
    const order = await (await db()).transaction(async (tx) => {
      const member = await lockClaimMember(tx, account.id);
      if (!member?.tier) throw new InputError("通过试做审核后即可接单");
      const row = await first<TaskTerms & { active: boolean; is_draft: boolean; open: boolean; capacity: number }>(
        tx, "SELECT *,claim_until>clock_timestamp() AS open FROM tasks WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [task]);
      if (!row) throw new InputError("任务不存在");
      const existing = await first<{ id: string }>(tx, "SELECT id FROM orders WHERE task_id=$1 AND account_id=$2 AND status<>'expired'", [task, account.id]);
      if (existing) return existing;
      if (member.frozen_until) throw new InputError(`账户已冻结，暂不能接新单或兑换。北京时间 ${dateTime(member.frozen_until)} 自动解冻。`);
      if (member.blocked_until) throw new InputError(`连续 3 个任务均被打回至少 3 次，已暂停接单 48 小时。北京时间 ${dateTime(member.blocked_until)} 恢复接单，已领取的任务仍可交付。`);
      const mode = taskSettlement(row);
      const amount = mode === "points" ? 0 : taskPrice(row,member.tier);
      if (!row.active || row.is_draft || !row.open || amount === null || !taskEligibleTiers(row).includes(member.tier)) throw new InputError("此任务当前不可领取");
      const used = await first<{ count: number }>(tx, "SELECT count(*)::int AS count FROM orders WHERE task_id=$1 AND status NOT IN ('cancelled','expired')", [task]);
      if (used && used.count >= row.capacity) throw new InputError(row.duration_seconds ? "任务已被领取" : "名额已领完");
      let points = null;
      if (row.duration_seconds !== null) {
        const { level, remaining } = await workerLevel(account.id, tx);
        const issue = claimDurationIssue(row.duration_seconds, remaining);
        if (issue) throw new InputError(issue);
        if (mode !== "cash") points = row.duration_seconds * level.rate;
      }
      const created = await first<{ id: string }>(tx, `INSERT INTO orders
        (task_id,account_id,title,requirements,material_url,preview_url,amount_cents,due_at,status,duration_seconds,point_tenths)
        SELECT id,$2,title,requirements,material_url,preview_url,$3,
          CASE WHEN duration_seconds IS NULL THEN due_at ELSE clock_timestamp()+delivery_hours*interval '1 hour' END,
          CASE WHEN duration_seconds IS NULL THEN 'claimed' ELSE 'inspection' END,duration_seconds,$4
        FROM tasks WHERE id=$1 RETURNING id`, [task, account.id, amount, points]);
      if (!created) throw new InputError("领取失败，请重试");
      await finishNotices(tx,task,"unclaimed");
      return created;
    });
    return `/?view=orders&item=${order.id}&done=claimed`;
  });
}

export async function submitOrder(_: Result, data: FormData) {
  return run(async () => {
    const account = await worker();
    const order = id(data);
    const submitted = await (await db()).transaction(async (tx) => {
      const row = await first<{ status: string; open: boolean; duration_seconds: number | null }>(tx, `SELECT status,duration_seconds,
        (CASE WHEN status='rework' THEN coalesce(rework_until,due_at) ELSE due_at END)>clock_timestamp() AS open
        FROM orders WHERE id=$1 AND account_id=$2 FOR UPDATE`, [order, account.id]);
      if (row?.status === "expired") return false;
      if (!row || !["inspection", "claimed", "rework"].includes(row.status)) throw new InputError("当前订单不可重复提交，等待审核结果");
      if (!row.open && row.duration_seconds !== null && row.status !== "rework") {
        await tx.query("UPDATE orders SET status='expired' WHERE id=$1", [order]);
        return false;
      }
      if (row.status === "inspection") throw new InputError("请先确认素材");
      if (!row.open) throw new InputError("提交已截止，请联系运营");
      await recordSubmission(tx, data, account.id, order);
      await tx.query("UPDATE orders SET status='pending',revision_kind=NULL,resolution=NULL WHERE id=$1", [order]);
      return true;
    });
    if (!submitted) return `/?view=orders&item=${order}`;
    return `/?view=orders&item=${order}&done=submitted`;
  });
}

export async function disputeOrder(_: Result, data: FormData) {
  return run(async () => {
    const account = await worker();
    const order = id(data);
    const reason = field(data, "note", "复核说明", 1000);
    await (await db()).transaction(async tx => {
      const changed = await first(tx, `UPDATE orders SET status='disputed',appeal_note=$3,appealed_at=clock_timestamp(),appeal_resolved_at=NULL
        WHERE id=$1 AND account_id=$2 AND status='rejected' RETURNING id`, [order, account.id, reason]);
      if (!changed) throw new InputError("当前订单不可申请复核");
      await enqueueNotice(tx, { kind: "appeal", targetId: order });
    });
    return `/?view=orders&item=${order}&done=submitted`;
  });
}

export async function reviewOrder(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const order = id(data);
    const decision = String(data.get("decision"));
    const revision = decision === "revise" ? "revise" : null;
    if (!isOrderDecision(decision)) throw new InputError("审核结果无效");
    const note = field(data, "note", "处理说明", 1000, decision === "approved");
    await reviewWithScreenshots(data, decision, async (tx) => {
      const row = await first<{ status: string; resolved_by: string | null; account_id: string; amount_cents: number; duration_seconds: number | null; overdue: boolean }>(
        tx, `SELECT status,resolved_by,account_id,amount_cents,duration_seconds,coalesce(rework_until,due_at)<=clock_timestamp() AS overdue
          FROM orders WHERE id=$1 FOR UPDATE`, [order]);
      if (!row) throw new InputError("订单不存在");
      if (decision === "cancelled" ? !["claimed", "rework"].includes(row.status) : !["pending", "disputed"].includes(row.status)) {
        throw new InputError("当前订单状态不允许此操作");
      }
      if (decision === "cancelled" && !row.overdue) throw new InputError("交付尚未截止");
      if (decision === "cancelled" && row.status === "claimed" && row.duration_seconds !== null) {
        await tx.query("UPDATE orders SET status='expired' WHERE id=$1", [order]);
        await auditPlatform(tx,actor.id,"回收逾期任务",order,note);
        return;
      }
      if (row.status === "disputed" && (row.resolved_by === actor.id || revision)) {
        throw new InputError("请由另一名审核员确认最终复核结果");
      }
      let submission = null;
      if (row.status === "pending") {
        const latest = await first<{ id: string; reviewed_at:Date|null }>(tx, "SELECT id,reviewed_at FROM submissions WHERE order_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1", [order]);
        if (!latest || latest.reviewed_at || data.get("submission") !== latest.id) throw new InputError("提交版本已更新，请重新打开审核记录");
        submission = latest.id;
        await rememberReview(tx,submission,decision,data);
        await saveDecisionSheet(tx,actor.id,submission,data,decision);
        await tx.query("UPDATE submissions SET review_note=$1,reviewed_by=$2,reviewed_at=now(),revision_kind=$3 WHERE id=$4",
          [note || null, actor.id, revision, latest.id]);
      }
      const penalty = await applyOrderDecision(tx, order, actor.id, decision, note, submission);
      if (penalty?.frozenUntil) {
        await auditPlatform(tx,actor.id,"首单第三次打回，冻结账户",row.account_id,`订单 ${order}，待兑换积分为零，免扣积分。解冻时间 ${dateTime(penalty.frozenUntil)}`);
      }
      if (penalty?.deductionHundredths) {
        await auditPlatform(tx,actor.id,"第三次打回扣分",order,`扣除本单 10%，共 ${penalty.deductionHundredths / 100} 积分`);
      }
      if (penalty?.blockedUntil) {
        await auditPlatform(tx,actor.id,"连续三单打回，暂停接单",row.account_id,`触发订单 ${order}，恢复时间 ${dateTime(penalty.blockedUntil)}`);
      }
      await finishNotices(tx, order, "delivery", "appeal");
      await auditPlatform(tx,actor.id,row.status === "disputed" ? "处理申诉" : "处理订单审核",order,note);
      if (decision === "approved") {
        await tx.query("INSERT INTO payouts(account_id,order_id,amount_cents) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
          [row.account_id, order, row.amount_cents]);
      }
      return submission;
    });
    const source = data.get("source");
    return reviewDestination(await db(),actor.id,data,`/admin/review/${order}?${source === "delivery" || source === "appeal" || source === "overdue" ? "source="+source+"&" : ""}done=reviewed`);
  });
}

export async function handlePayout(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const payout = id(data);
    const paid = data.get("phase") === "paid";
    const reference = paid ? field(data, "reference", "成功转账流水", 120) : null;
    await (await db()).transaction(async tx => {
      const recipient = await first<{frozen_until: Date | null}>(tx, `
        SELECT CASE WHEN a.frozen_until>clock_timestamp() THEN a.frozen_until END AS frozen_until
        FROM ledger_members a JOIN payouts p ON p.account_id=a.id WHERE p.id=$1 FOR NO KEY UPDATE OF a`, [payout]);
      if (!recipient) throw new InputError("找不到此笔兑换");
      if (recipient.frozen_until) throw new InputError(`账户已冻结，${dateTime(recipient.frozen_until)}（北京时间）自动解冻后可办理兑换。`);
      if (paid && reference) {
        const changed = await first(tx, `UPDATE payouts SET status='paid',reference=$1,paid_at=now(),paid_by=$2
          WHERE id=$3 AND status='processing' AND handled_by=$2 RETURNING id`, [reference, actor.id, payout]);
        if (!changed) throw new InputError("请由正在办理此款项的人员登记");
        await auditPlatform(tx,actor.id,"登记用户兑换",payout,reference);
      } else {
        const changed = await first(tx, `UPDATE payouts SET status='processing',handled_by=$1,handled_at=now()
          WHERE id=$2 AND status='unpaid' RETURNING id`, [actor.id, payout]);
        if (!changed) throw new InputError("这笔兑换正在办理或已经完成");
      }
    }).catch(error => {
      if (error?.code === "23505") throw new InputError("此转账流水已登记");
      throw error;
    });
    const order = data.get("order");
    return data.get("source") === "calculation" && uuid(order) ? "/admin?view=points&item="+order+"&done=saved" : "/admin?view=payouts&done=saved";
  });
}
