import { reverseDecision } from "@/app/admin/review/actions";
import { lessonRefs, topicList } from "@/lib/lesson-catalog";
import { db, first } from "@/lib/db";
import { activeBatch, studioData } from "@/lib/review-session";
import { listFilters } from "@/lib/review-sheet";
import { ReviewStudio } from "./admin/ReviewStudio";
import "./admin/review-center.css";
import { Pagination } from "./Pagination";
import { TaskNumbers } from "@/components/TaskNumbers";
import { importedReviewNote, isDemoTask } from "@/lib/demo-records";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { reviewOrder, reviewTraining } from "@/app/actions";
import { dateTime, history, money, settings } from "@/lib/records";
import { pointLabel } from "@/lib/workbench";
import { type OrderReview, queueTypes, type QueueType } from "@/lib/admin-review";
import { courseVersion } from "@/lib/platform-course";
import { workerReferral } from "@/lib/recruiting";
import { overdueReview, type ReviewItem } from "@/lib/review";
import { ActionForm } from "./ActionForm";
import { Empty, External, Status, SubmissionHistory } from "./Records";
import { HistoryVideos, ReviewVideos } from "./admin/ReviewVideos";
import { isVideoUrl } from "./worker/Primitives";
import { TrainingScoreInput } from "./TrainingScoreInput";
import { PendingReviewNav } from "./admin/PendingReviewNav";
import { ReviewFeedback } from "./admin/ReviewFeedback";
import { AssetReviewHistory } from "./admin/AssetReviewHistory";
import "./review.css";

export function ReviewBackLink({ source }: { source?: string }) {
  const filter = source && Object.hasOwn(queueTypes,source) ? "&type="+source : "";
  return <Link className="button secondary review-back" href={"/admin?view=review"+filter}><ArrowLeft size={16} aria-hidden="true" />返回审核列表</Link>;
}

function ReviewDecision({ item, submission, epoch, score, source, remaining, revisionCount, firstAtZero }: {
  item: ReviewItem; epoch?:number; remaining: number; revisionCount: number; firstAtZero: boolean; submission?: string; score: boolean; source?: string;
}) {
  const training = item.kind === "training";
  const revisionImpact = training ? "" : revisionCount < 2 ? `这是第 ${revisionCount + 1} 次打回，只警告，不扣分。` :
    revisionCount === 2 && firstAtZero ? "首单第 3 次打回，当前待兑换积分为零。本单免扣，账户将冻结 24 小时，期间不能接新单或兑换，仍可修改交付。" :
    revisionCount === 2 && item.point_tenths !== null ?
      `这是第 3 次打回，将扣除本单 10%（${pointLabel(item.point_tenths / 10)}）。连续 3 个任务均达到 3 次打回，将暂停接单 48 小时。` :
      `这是第 ${revisionCount + 1} 次打回，本次不扣分。`;
  const confirmation = {
    basic: "确认通过试做并将成员定为基础资格？",
    pro: "确认通过试做并将成员定为进阶资格？",
    approved: item.status === "disputed" ? "确认申诉复核通过？" : "确认通过本次交付验收？",
    rejected: item.status === "disputed" ? "确认维持不通过的复核结果？" : "确认将本次交付标记为不通过？",
    revise: "确认退回修改？" + revisionImpact,
    cancelled: "确认关闭该逾期订单？",
  };
  return <section className="surface body-section" aria-labelledby="decision-heading">
    <h2 id="decision-heading">审核处理</h2>
    <ActionForm className="work-form" action={training ? reviewTraining : reviewOrder} confirm={confirmation}>
      <input name="id" type="hidden" value={item.id} />
      <input name="epoch" type="hidden" value={epoch??0}/>
      {submission && <input name="submission" type="hidden" value={submission} />}
      {source && <input name="source" type="hidden" value={source} />}
      {score && <TrainingScoreInput />}
      <ReviewFeedback revisionImpact={revisionImpact} scored={score} training={training} overdue={overdueReview(item)} disputed={item.status === "disputed"}
        points={item.point_tenths !== null} remaining={remaining} />
    </ActionForm>
  </section>;
}

export async function ReviewDetail({ item, order, source, channel,page,actor,batchId,version,round,filters }: { actor:string;batchId?:string;version?:string;round?:string;filters?:string;page:number; item: ReviewItem; order?: OrderReview; source?: string; channel?: string | null }) {
  const training = item.kind === "training";
  const [records, referral, config] = await Promise.all([
    history(item.account_id, training ? null : item.id,page), training && item.account_id ? workerReferral(item.account_id) : undefined,
    training ? settings() : undefined,
  ]);
  const latest = records.latest;
  const demo = order && isDemoTask(order.import_number ?? order.code);
  const historyRows = demo ? records.rows.map(row => ({ ...row, review_note: importedReviewNote(row.review_note) })) : records.rows;
  const repeatedApproval = demo && order.status === "approved" && item.resolution === latest?.review_note;
  const netPoints = order?.net_point_hundredths != null ? order.net_point_hundredths / 10 : item.point_tenths;
  const original = order?.preview_url && isVideoUrl(order.preview_url) ? order.preview_url : undefined;
  const comparison = latest?.url && isVideoUrl(latest.url) ? latest.url :
    latest?.attachment_name && isVideoUrl(latest.attachment_name) ? `/files/${latest.id}?preview=1` : undefined;
  const pinned = latest?.course_version;
  const rubric = pinned ? (await courseVersion(pinned))?.content.rubric_url : config?.rubric_url;
  const canReview = training ? item.status === "pending" && Boolean(records.latest) : Boolean(order?.pending);
  const kind = source && Object.hasOwn(queueTypes,source) ? queueTypes[source as QueueType] : training ? "培训试做" : "订单详情";
  const appeal = order?.appeal_note ?? (order?.status === "disputed" ? order.resolution : null);
  const status = canReview && order && overdueReview(item) ? "已超时" : order && item.status === "pending" ? "待验收" : undefined;
  const queueKind = training ? "training" : source === "appeal" || source === "overdue" || source === "delivery" ? source :
    item.status === "disputed" ? "appeal" : overdueReview(item) || item.status === "expired" ? "overdue" : "delivery";
  const studio=latest && (queueKind==="training" || queueKind==="delivery") ? await studioData(await db(),actor,latest.id) : undefined;
  const undo=studio&&latest?.reviewed_at&&!order?.appealed_at&&(!round||round===latest.id)?await first<{token:string}>(await db(),
    "SELECT token FROM review_reversals r JOIN submissions s ON s.id=r.submission_id WHERE s.id=$1 AND s.reviewed_by=$2",[latest.id,actor]):undefined;
  const lessons=studio?lessonRefs(await topicList(await db())):[];
  const active=batchId ? await activeBatch(await db(),actor) : undefined;
  const batch=active && active.id===batchId && active.items.some(i=>i.id===item.id&&i.submission===version) ? active : undefined;
  const back=batch?.filters??listFilters(filters??("type="+queueKind));
  const decision=canReview && (latest || queueKind==="overdue" || queueKind==="appeal") && <ReviewDecision key={latest?.id ?? item.id} item={item} firstAtZero={Boolean(order?.first_at_zero)} revisionCount={order?.revision_count ?? 0} remaining={Math.max(0,order?.remaining_seconds ?? 0)} submission={latest?.id} epoch={latest?.review_epoch} score={Boolean(referral)} source={source} />;
  return <>
    <div className="row-head">
      <Link className="button secondary review-back" href={"/admin?view=review&"+back+"#row-"+item.id}><ArrowLeft size={16}/>{batch?"暂停并返回":"返回审核列表"}</Link>
      {!batch && <PendingReviewNav kind={queueKind} id={item.id} />}
    </div>
    <div className="page-heading rc-heading">
      <div><h1>{item.title}</h1><p className="meta">{kind} · {item.username} · {order?.team ?? channel ?? "直属成员"} · {order ? <TaskNumbers code={order.code} orderId={order.id} copy /> : <span className="mono">{item.id.slice(0,8).toUpperCase()}</span>}</p></div>
      <div className="actions">
        {netPoints !== null ? <strong className="money">{pointLabel(netPoints)}</strong> :
          item.amount_cents !== null && <span className="meta">兑换金额 {money(item.amount_cents)}</span>}
        <Status value={item.status} label={status} />
      </div>
    </div>
    {undo&&latest&&<details className="wb-panel"><summary>撤销本轮审核结论</summary>
      <ActionForm action={reverseDecision} className="work-form" confirm="确认恢复待审核？本轮意见和标注将保留为私人草稿，截图需重新上传。">
        <input type="hidden" name="id" value={latest.id}/><input type="hidden" name="token" value={undo.token}/>
        <label>撤销原因<input name="reason" maxLength={300} required/></label>
        <button className="button secondary">撤销并恢复待审</button>
      </ActionForm></details>}
    {studio && latest && <ReviewStudio lessons={lessons} key={latest.id+":"+latest.review_epoch+":"+round+":"+batchId} {...studio} original={original}
      filters={back} batch={batch} round={round??version} stale={Boolean(batchId && (!batch||version!==latest.id)) || latest.id!==studio.versions[0]?.id}>
      {decision}
    </ReviewStudio>}
    <div className="review-detail">
      <section className="surface body-section" aria-labelledby="evidence-heading">
        <h2 id="evidence-heading">{training ? "试做材料" : "本次审核材料"}</h2>
        {latest && <p className="meta"><strong>最新提交 · 第 {records.pagination.total} 次</strong>{dateTime(latest.created_at)}</p>}
        {!studio && <ReviewVideos key={latest?.id} rar={/\.rar$/i.test(latest?.attachment_name ?? "")} original={original} comparison={comparison}
          archive={latest?.attachment_name && /\.(zip|rar)$/i.test(latest.attachment_name) ? "/files/" + latest.id : undefined} />}
        {item.requirements && <><h2>交付要求</h2><p className="verbatim">{item.requirements}</p></>}
        {pinned && <p className="meta">提交使用课程 V{pinned}</p>}
        {rubric && <External url={rubric}>查看培训交付要求</External>}
        {order?.preview_url && !original && <External url={order.preview_url}>查看原片</External>}
        {order?.material_url && <External url={order.material_url}>查看任务素材</External>}
        {!studio && latest && <div className="links">
          {latest.attachment_name && <a className="external" href={`/files/${latest.id}`}>下载 {latest.attachment_name}</a>}
          {latest.url && <External url={latest.url}>打开成果链接</External>}
        </div>}
        {latest?.worker_note && <p className="verbatim">成员说明 · {latest.worker_note}</p>}
        {order?.duration_seconds && netPoints !== null && <p className="meta">锁定时长 {order.duration_seconds} 秒 · 本单 {pointLabel(netPoints)}</p>}
        {order && order.revision_count > 0 && <p className="notice warning">本单已打回 {order.revision_count} 次。
          {order.first_freeze_at && <>首单第 3 次打回时待兑换积分为零，本单免扣积分。</>}
          {order.frozen_until && <>账户已冻结至 {dateTime(order.frozen_until)}（北京时间）。</>}
          {order.third_return_at && order.point_tenths !== null && <>第 3 次已扣 {pointLabel(order.point_tenths / 10)}（10%），后续不再扣分。</>}
          {order.blocked_until && <>该成员已暂停接单至 {dateTime(order.blocked_until)}（北京时间）。</>}
        </p>}
        {(source === "appeal" || appeal) && <div className="surface adm-card">
          <h2>申诉信息</h2>
          {order?.appealed_at && <p className="meta">申请时间 {dateTime(order.appealed_at)}</p>}
          {appeal && <p className="verbatim">{appeal}</p>}
          {order?.original_note && <p className="verbatim">初次审核反馈 · {demo ? importedReviewNote(order.original_note) : order.original_note}</p>}
          {order?.appeal_resolved_at && <p className="meta">复核时间 {dateTime(order.appeal_resolved_at)}</p>}
        </div>}
        {item.resolution && item.resolution !== appeal && !repeatedApproval && <p className="notice warning">{item.resolution}</p>}
      </section>
      {!studio && decision}
    </div>
    {order && <AssetReviewHistory url={order.preview_url} />}
    <section className="surface body-section review-history" aria-labelledby="submissions-heading">
      <h2 id="submissions-heading">提交与审核记录</h2>
      {demo && records.pagination.total > 1 && <p className="meta">各次提交共用同一份交付包。</p>}
      {!studio && records.rows.map((record, index) => record.id !== latest?.id && record.attachment_name && /\.(zip|rar)$/i.test(record.attachment_name) &&
        <HistoryVideos key={record.id} original={original} rar={/\.rar$/i.test(record.attachment_name)} archive={"/files/" + record.id}
          title={`查看第 ${records.firstVersion - index} 次提交的视频 · ${dateTime(record.created_at)}`} />)}
      {records.pagination.total ? <SubmissionHistory records={{ ...records, rows: historyRows }} /> : <Empty>当前没有提交记录。</Empty>}
      {records.pagination.pages>1 && <Pagination pagination={records.pagination} anchor="submissions-heading" />}
    </section>
  </>;
}
