import { TaskNumbers } from "@/components/TaskNumbers";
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
import { ReviewVideos } from "./admin/ReviewVideos";
import { isVideoUrl } from "./worker/Primitives";
import { TrainingScoreInput } from "./TrainingScoreInput";
import { PendingReviewNav } from "./admin/PendingReviewNav";
import { ReviewFeedback } from "./admin/ReviewFeedback";
import "./review.css";

export function ReviewBackLink({ source }: { source?: string }) {
  const filter = source && Object.hasOwn(queueTypes,source) ? "&type="+source : "";
  return <Link className="external review-back" href={"/admin?view=review"+filter}><ArrowLeft size={16} aria-hidden="true" />返回审核列表</Link>;
}

function ReviewDecision({ item, submission, score, source }: {
  item: ReviewItem; submission?: string; score: boolean; source?: string;
}) {
  const training = item.kind === "training";
  const confirmation = {
    basic: "确认通过试做并将成员定为基础资格？",
    pro: "确认通过试做并将成员定为进阶资格？",
    approved: item.status === "disputed" ? "确认申诉复核通过？" : "确认通过本次交付验收？",
    rejected: item.status === "disputed" ? "确认维持不通过的复核结果？" : "确认将本次交付标记为不通过？",
    redo: "确认退回重做？成员将收到处理说明和重做时限。",
    revise: "确认退回修改？成员将收到处理说明和修改时限。",
    cancelled: "确认关闭该逾期订单？",
  };
  return <section className="surface body-section" aria-labelledby="decision-heading">
    <h2 id="decision-heading">审核处理</h2>
    <ActionForm className="work-form" action={training ? reviewTraining : reviewOrder} confirm={confirmation}>
      <input name="id" type="hidden" value={item.id} />
      {submission && <input name="submission" type="hidden" value={submission} />}
      {source && <input name="source" type="hidden" value={source} />}
      {score && <TrainingScoreInput />}
      <ReviewFeedback scored={score} />
      {item.status === "pending" && <label className="short-field">重做或修改时限（小时）<input name="hours" type="number" min={1} max={720} defaultValue={48} /></label>}
      <div className="actions">{training ? <>
        <button className="button" name="decision" value="basic">通过并定为基础</button>
        <button className="button secondary" name="decision" value="pro">通过并定为进阶</button>
      </> : overdueReview(item) ?
        <button className="button secondary" name="decision" value="cancelled">关闭逾期订单</button> : <>
          <button className="button" name="decision" value="approved">{item.status === "disputed" ? "改判通过" : item.point_tenths !== null ? "通过并计入积分" : "通过验收"}</button>
          <button className="button secondary" name="decision" value="rejected">{item.status === "disputed" ? "维持不通过" : "不通过"}</button>
        </>}
        {item.status === "pending" && <>
          <button className="button secondary" name="decision" value="redo">打回重做</button>
          <button className="button secondary" name="decision" value="revise">打回修改</button>
        </>}
      </div>
    </ActionForm>
  </section>;
}

export async function ReviewDetail({ item, order, source, channel }: { item: ReviewItem; order?: OrderReview; source?: string; channel?: string | null }) {
  const training = item.kind === "training";
  const [records, referral, config] = await Promise.all([
    history(item.account_id, training ? null : item.id), training ? workerReferral(item.account_id) : undefined,
    training ? settings() : undefined,
  ]);
  const latest = records[0];
  const original = order?.preview_url && isVideoUrl(order.preview_url) ? order.preview_url : undefined;
  const comparison = latest?.url && isVideoUrl(latest.url) ? latest.url :
    latest?.attachment_name && isVideoUrl(latest.attachment_name) ? `/files/${latest.id}?preview=1` : undefined;
  const pinned = latest?.course_version;
  const rubric = pinned ? (await courseVersion(pinned))?.content.rubric_url : config?.rubric_url;
  const canReview = training ? item.status === "pending" && Boolean(records[0]) : Boolean(order?.pending);
  const kind = source && Object.hasOwn(queueTypes,source) ? queueTypes[source as QueueType] : training ? "培训试做" : "订单详情";
  const appeal = order?.appeal_note ?? (order?.status === "disputed" ? order.resolution : null);
  const status = canReview && order && overdueReview(item) ? "已超时" : order && item.status === "pending" ? "待验收" : undefined;
  const queueKind = training ? "training" : source === "appeal" || source === "overdue" || source === "delivery" ? source :
    item.status === "disputed" ? "appeal" : overdueReview(item) || item.status === "expired" ? "overdue" : "delivery";
  return <>
    <div className="row-head">
      <ReviewBackLink source={source} />
      <PendingReviewNav kind={queueKind} id={item.id} />
    </div>
    <div className="page-heading">
      <div><h1>{item.title}</h1><p className="meta">{kind} · {item.username} · {order?.team ?? channel ?? "直属成员"} · {order ? <TaskNumbers code={order.code} orderId={order.id} copy /> : <span className="mono">{item.id.slice(0,8).toUpperCase()}</span>}</p></div>
      <div className="actions">
        {item.point_tenths !== null ? <strong className="money">{pointLabel(item.point_tenths)}</strong> :
          item.amount_cents !== null && <span className="meta">兑换金额 {money(item.amount_cents)}</span>}
        <Status value={item.status} label={status} />
      </div>
    </div>
    <div className="review-detail">
      <section className="surface body-section" aria-labelledby="evidence-heading">
        <h2 id="evidence-heading">{training ? "试做材料" : "本次审核材料"}</h2>
        <ReviewVideos key={latest?.id} original={original} comparison={comparison}
          archive={latest?.attachment_name && /\.zip$/i.test(latest.attachment_name) ? "/files/" + latest.id : undefined} />
        {item.requirements && <><h2>交付要求</h2><p className="verbatim">{item.requirements}</p></>}
        {pinned && <p className="meta">提交使用课程 V{pinned}</p>}
        {rubric && <External url={rubric}>查看培训交付要求</External>}
        {order?.preview_url && !original && <External url={order.preview_url}>查看原片</External>}
        {order?.material_url && <External url={order.material_url}>查看任务素材</External>}
        {latest && <div className="links">
          {latest.attachment_name && <a className="external" href={`/files/${latest.id}`}>下载 {latest.attachment_name}</a>}
          {latest.url && <External url={latest.url}>打开成果链接</External>}
        </div>}
        {latest?.worker_note && <p className="verbatim">成员说明 · {latest.worker_note}</p>}
        {order?.duration_seconds && order.point_tenths !== null && <p className="meta">锁定时长 {order.duration_seconds} 秒 · 本单 {pointLabel(order.point_tenths)}</p>}
        {(source === "appeal" || appeal) && <div className="surface adm-card">
          <h2>申诉信息</h2>
          {order?.appealed_at && <p className="meta">申请时间 {dateTime(order.appealed_at)}</p>}
          {appeal && <p className="verbatim">{appeal}</p>}
          {order?.original_note && <p className="verbatim">初次审核反馈 · {order.original_note}</p>}
          {order?.appeal_resolved_at && <p className="meta">复核时间 {dateTime(order.appeal_resolved_at)}</p>}
        </div>}
        {item.resolution && item.resolution !== appeal && <p className="notice warning">{item.resolution}</p>}
      </section>
      {canReview && <ReviewDecision item={item} submission={latest?.id} score={Boolean(referral)} source={source} />}
    </div>
    <section className="surface body-section review-history" aria-labelledby="submissions-heading">
      <h2 id="submissions-heading">提交与审核记录</h2>
      {records.slice(1).map((record, index) => record.attachment_name && /\.zip$/i.test(record.attachment_name) &&
        <details key={record.id}>
          <summary>查看第 {records.length - index - 1} 次提交的视频 · {dateTime(record.created_at)}</summary>
          <ReviewVideos original={original} archive={"/files/" + record.id} />
        </details>)}
      {records.length ? <SubmissionHistory records={records} /> : <Empty>当前没有提交记录。</Empty>}
    </section>
  </>;
}
