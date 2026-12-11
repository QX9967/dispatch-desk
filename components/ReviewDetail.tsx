import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { reviewOrder, reviewTraining } from "@/app/actions";
import { history, money, settings } from "@/lib/records";
import { workerReferral } from "@/lib/recruiting";
import { overdueReview, reviewStatusLabel, type ReviewItem } from "@/lib/review";
import { ActionForm } from "./ActionForm";
import { Empty, External, Status, SubmissionHistory } from "./Records";
import { TrainingScoreInput } from "./TrainingScoreInput";
import "./review.css";

export function ReviewBackLink({ training }: { training?: boolean }) {
  return <Link className="external review-back" href={training ? "/admin?view=training-review" : "/admin"}><ArrowLeft size={16} aria-hidden="true" />返回审核列表</Link>;
}

function ReviewDecision({ item, submission, score, trainingSource }: {
  item: ReviewItem; submission?: string; score: boolean; trainingSource?: boolean;
}) {
  const training = item.kind === "training";
  return <section className="surface body-section" aria-labelledby="decision-heading">
    <h2 id="decision-heading">审核处理</h2>
    <ActionForm className="work-form" action={training ? reviewTraining : reviewOrder}>
      <input name="id" type="hidden" value={item.id} />
      {training && <input name="submission" type="hidden" value={submission} />}
      {trainingSource && <input name="source" type="hidden" value="training" />}
      {score && <TrainingScoreInput />}
      <label>{score ? "给成员的反馈" : "处理说明"}<textarea name="note" maxLength={1000} rows={3} required={score}
        placeholder={score ? "填写通过依据或需要补交的内容" : "退回、拒绝或关闭时填写原因"} /></label>
      {item.status === "pending" && <label className="short-field">补交时限（小时）<input name="hours" type="number" min={1} max={720} defaultValue={48} /></label>}
      <div className="actions">{training ? <>
        <button className="button" name="decision" value="basic">通过并定为基础</button>
        <button className="button secondary" name="decision" value="pro">通过并定为进阶</button>
        <button className="button secondary" name="decision" value="rework">退回补交</button>
        <button className="button secondary" name="decision" value="invalid">判为无效提交</button>
      </> : overdueReview(item) ?
        <button className="button secondary" name="decision" value="cancelled">关闭逾期订单</button> : <>
          <button className="button" name="decision" value="approved">通过并生成报酬</button>
          {item.status === "pending" && <button className="button secondary" name="decision" value="rework">退回补交</button>}
          <button className="button secondary" name="decision" value="rejected">不通过</button>
        </>}</div>
    </ActionForm>
  </section>;
}

export async function ReviewDetail({ item, trainingSource }: { item: ReviewItem; trainingSource?: boolean }) {
  const training = item.kind === "training";
  const [records, referral, config] = await Promise.all([
    history(item.account_id, training ? null : item.id), training ? workerReferral(item.account_id) : undefined,
    training ? settings() : undefined,
  ]);
  const canReview = !training || (item.status === "pending" && records[0]);
  return <>
    <ReviewBackLink training={trainingSource} />
    <div className="page-heading">
      <div><h1>{item.title}</h1><p className="meta">{item.username} <span className="mono">{item.id}</span></p></div>
      <div className="actions">
        {item.amount_cents !== null && <strong className="money">{money(item.amount_cents)}</strong>}
        <Status value={item.status} label={reviewStatusLabel(item)} />
      </div>
    </div>
    <div className="review-detail">
      <section className="surface body-section" aria-labelledby="submissions-heading">
        {item.requirements && <><h2>交付要求</h2><p className="verbatim">{item.requirements}</p></>}
        {config?.rubric_url && <External url={config.rubric_url}>查看培训交付要求</External>}
        {item.resolution && <p className="notice warning">{item.resolution}</p>}
        <h2 id="submissions-heading">提交与审核记录</h2>
        {records.length ? <SubmissionHistory records={records} /> : <Empty>当前没有提交记录。</Empty>}
      </section>
      {canReview && <ReviewDecision item={item} submission={records[0]?.id} score={Boolean(referral)} trainingSource={trainingSource} />}
    </div>
  </>;
}
