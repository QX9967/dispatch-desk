import { ReviewScreenshots } from "@/components/ReviewScreenshots";
import Link from "next/link";
import { ArrowRight, Boxes, PackageOpen, Play, Wrench } from "lucide-react";
import { submitTraining } from "@/app/actions";
import { External, Status } from "@/components/Records";
import { currentAccount, type Account } from "@/lib/auth";
import { practiceFiles, type CourseContent } from "@/lib/course-content";
import { acceptedAgreement, courseAgreement, liveCourse } from "@/lib/platform-course";
import { db, first } from "@/lib/db";
import { dateTime, history, money, settings, type Settings } from "@/lib/records";
import { referralLabel, workerReferral } from "@/lib/recruiting";
import { DeliveryForm, DeliveryHistory, DeliveryRules, SubmissionResult } from "./Delivery";
import { ConceptGallery, FrameCompare } from "./CourseMedia";
import { CourseTools } from "./CourseTools";
import { isVideoUrl, PageHeading } from "./Primitives";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { PracticeDownloads } from "./PracticeDownloads";
import { Countdown } from "./Countdown";
import { TrackLearning } from "./TrackLearning";

function Tutorial({ url }: { url: string }) {
  return isVideoUrl(url) ? <WorkspaceDialog title="数渡小梦全流程教程" label="观看教程">
    <video controls playsInline preload="metadata" src={url} aria-label="数渡小梦全流程教程" />
  </WorkspaceDialog> : <External url={url}>观看教程</External>;
}

async function CourseResources({ config, course, version, account }: {
  config: Settings; course?: CourseContent; version?: number; account?: Account;
}) {
  const actor = account ?? await currentAccount();
  if (!actor) return null;
  const downloads = practiceFiles({ ...config, model_url: course?.model_url });
  const agreement = await courseAgreement(course);
  const needsAgreement = version && agreement && !await acceptedAgreement(actor.id, agreement);
  return <section className="wb-section" id="course-resources">
    <div className="wb-section-head"><h2>课程资源</h2><p>项目 1 · 白模动作校正</p></div>
    <div className="wb-resources">
      <article className="wb-panel"><PackageOpen size={21} aria-hidden="true" />
        <div><h3>练习资料</h3><p>工程、原片、白模与对比视频</p></div>
        {downloads.some(({ url }) => url) ?
          <PracticeDownloads key={actor.id + ":" + version + ":" + agreement} accountId={actor.id}
            version={version} agreement={agreement} initialFiles={needsAgreement ? null : downloads} />
          : <small>练习素材待发布</small>}
      </article>
      <article className="wb-panel"><Wrench size={21} aria-hidden="true" />
        <div><h3>制作工具</h3></div>
        <CourseTools tools={course?.tools} />
      </article>
      <article className="wb-panel"><Play size={21} aria-hidden="true" />
        <div><h3>全流程教程</h3><p>数渡小梦白模制作录屏</p></div>
        {config.tutorial_url ? <Tutorial url={config.tutorial_url} /> : <small>视频待发布</small>}
      </article>
    </div>
  </section>;
}

export async function TrainingView({ page=1, account, preview, learning, justSubmitted, courseOverride, version }: {
  page?:number; account?: Account; preview?: boolean; learning?: boolean; justSubmitted?: boolean; courseOverride?: CourseContent; version?: number;
}) {
  const worker = account?.role === "worker" ? account : undefined;
  const [settingsRow, training, records, referral, published] = await Promise.all([
    settings(),
    worker ? db().then(sql => first<{ status: string; rework_until: Date | null }>(sql, "SELECT * FROM training WHERE account_id=$1", [worker.id])) : undefined,
    worker ? history(worker.id, null,page) : undefined,
    worker ? workerReferral(worker.id) : undefined,
    courseOverride ? undefined : liveCourse(),
  ]);
  const course = courseOverride ?? published?.content;
  const courseVersion = version ?? published?.version;
  const config = { ...settingsRow, ...course };
  const fullCourse = account || preview;
  const rewardDeadline = training?.rework_until ? +new Date(training.rework_until) : 0;
  const now = Date.now();
  return <>
    {referral && !referral.learning_started_at && !training && <TrackLearning />}
    <PageHeading title={preview ? "课程预览" : learning ? `${account?.username}的新人培训` : "新人培训"}
      description={preview ? "成员通过自己的学习链接提交试做，由平台审核。" : "学习白模制作、查看课程资源，完成试做后开通接单资格。"}
      aside={!preview && <Status value={training?.status ?? "info"} label={account?.role === "admin" ? "管理员浏览" :
        training?.status === "rework" ? "待修改" : training ? undefined : "待通过培训"} />} />
    <section className="wb-course">
      <div className="wb-course-copy">
        <span><Boxes size={17} aria-hidden="true" />新人培训{courseVersion ? ` · 已发布 V${courseVersion}` : " · 课程草稿"}</span>
        <h2>{course?.title ?? "AI 视频白模实训"}</h2>
        <p>{course?.intro ?? "对照原片校正角色动作与画面，制作并提交第一份白模作品。"}</p>
        <div className="actions">
          {fullCourse ? config.tutorial_url ? <a className="button wb-warm" href="#course-resources">查看课程资源 <ArrowRight size={15} /></a> : <a className="button wb-warm" href="#training-work">查看试做要求 <ArrowRight size={15} /></a>
            : <Link className="button wb-warm" href="/login">登录并进入培训 <ArrowRight size={15} /></Link>}
        </div>
      </div>
      <FrameCompare />
    </section>
    <ConceptGallery slides={course?.slides} />
    {fullCourse && <>
      <CourseResources config={config} course={course} version={courseVersion} account={account} />
      <div className="wb-columns wb-section" id="training-work">
        <div className="wb-stack">
          <section className="wb-panel"><h2>试做要求</h2>
            {referral && worker && <p className="meta">招募核对编号 <span className="mono">{referralLabel(worker.id)}</span></p>}
            <p className="verbatim">{config.tutorial}</p>
            {account?.bonus_until && <p className="notice info">新人奖励 {money(account.bonus_cents)}，首次有效提交截止 {dateTime(account.bonus_until)}（北京时间）。</p>}
            {training?.status === "rework" && training.rework_until && <p className="notice warning">试做已打回修改。{records?.latest?.review_note}
              {rewardDeadline > now && <span> 新人奖励剩余时间 <Countdown key={rewardDeadline} deadline={rewardDeadline} initial={rewardDeadline - now} /></span>}
              <br />新人奖励的版本提交截止为 {dateTime(training.rework_until)}，超过时限仍可重新提交试做。</p>}
            {training?.status === "rework" && <><ReviewScreenshots ids={records?.latest?.screenshots} /><Link className="wb-text-link" href={"/?view=changes&item="+worker?.id}>到修改中心查看标注和修改方法</Link></>}
            {training?.status === "approved" && <Link className="button" href="/?view=tasks">去任务大厅 <ArrowRight size={16} /></Link>}
            {training?.status === "pending" && <p className="notice info">试做已提交，请等待人工审核。</p>}
          </section>
          {worker && (!training || training.status === "rework") && <DeliveryForm action={submitTraining} learning={learning} courseVersion={published?.version} label={training ? "修改后重新提交试做" : "提交试做"} />}
          {worker && records && <DeliveryHistory records={records} />}
        </div>
        <aside className="wb-stack">
          <section className="wb-panel"><h2>交付格式</h2><DeliveryRules />
            <details><summary>提交前自检</summary><ul>
              <li>确认原片和工程素材有权使用。</li>
              <li>核对起止帧、画面、角色动作和比例。</li>
              <li>逐帧检查最后一秒，排除黑帧、错位和卡顿。</li>
            </ul></details>
          </section>
        </aside>
      </div>
    </>}
    {worker && records && training && <SubmissionResult kind="training" status={training.status}
      statusLabel={training.status === "rework" ? "待修改" : undefined}
      records={records} justSubmitted={justSubmitted} deadline={training.rework_until} />}
  </>;
}
