import Link from "next/link";
import { ArrowRight, Boxes, PackageOpen, Play, Wrench } from "lucide-react";
import { submitTraining } from "@/app/actions";
import { External, Status } from "@/components/Records";
import type { Account } from "@/lib/auth";
import { db, first } from "@/lib/db";
import { dateTime, history, money, settings, type Settings } from "@/lib/records";
import { referralLabel, workerReferral } from "@/lib/recruiting";
import { DeliveryForm, DeliveryHistory, DeliveryRules } from "./Delivery";
import { ConceptGallery, FrameCompare } from "./CourseMedia";
import { isVideoUrl, PageHeading } from "./Primitives";
import { WorkspaceDialog } from "./WorkspaceDialog";

function Tutorial({ url }: { url: string }) {
  return isVideoUrl(url) ? <WorkspaceDialog title="数渡小梦全流程教程" label="观看教程">
    <video controls playsInline preload="metadata" src={url} aria-label="数渡小梦全流程教程" />
  </WorkspaceDialog> : <External url={url}>观看教程</External>;
}

function CourseResources({ config }: { config: Settings }) {
  return <section className="wb-section">
    <div className="wb-section-head"><h2>课程资源</h2><p>项目 1 · 白模动作校正</p></div>
    <div className="wb-resources">
      <article className="wb-panel"><PackageOpen size={21} aria-hidden="true" />
        <div><h3>练习素材</h3><p>工程、原片、白模与对比视频</p></div>
        {config.practice_url ? <External url={config.practice_url}>下载素材包</External> : <small>素材待发布</small>}
      </article>
      <article className="wb-panel"><Wrench size={21} aria-hidden="true" />
        <div><h3>制作工具</h3><p>Blender、PotPlayer、剪映</p></div>
        <WorkspaceDialog title="制作工具" label="查看下载入口" secondary>
          <div className="wb-stack">
            <External url="https://www.blender.org/download/">Blender · 编辑工程与校正动作</External>
            <External url="https://potplayer.tv/">PotPlayer · Windows 逐帧查看</External>
            <External url="https://apps.apple.com/cn/app/id1529999940">剪映专业版 · macOS</External>
          </div>
        </WorkspaceDialog>
      </article>
      <article className="wb-panel"><Play size={21} aria-hidden="true" />
        <div><h3>全流程教程</h3><p>数渡小梦白模制作录屏</p></div>
        {config.tutorial_url ? <External url={config.tutorial_url}>打开教程资源</External> : <small>视频待发布</small>}
      </article>
    </div>
  </section>;
}

export async function TrainingView({ account }: { account?: Account }) {
  const [config, training, records, referral] = await Promise.all([
    settings(),
    account ? db().then(sql => first<{ status: string; rework_until: Date | null }>(sql, "SELECT * FROM training WHERE account_id=$1", [account.id])) : undefined,
    account ? history(account.id, null) : [],
    account ? workerReferral(account.id) : undefined,
  ]);
  return <>
    <PageHeading title="新人培训" description="学习白模制作、查看课程资源，完成试做后开通接单资格。"
      aside={<Status value={training?.status ?? "info"} label={training ? undefined : "待通过培训"} />} />
    <section className="wb-course">
      <div className="wb-course-copy">
        <span><Boxes size={17} aria-hidden="true" />新人培训 · 入门课程</span>
        <h2>AI 视频白模实训</h2>
        <p>对照原片校正角色动作与镜头，制作并提交第一份白模作品。</p>
        <div className="actions">
          {account ? config.tutorial_url ? <Tutorial url={config.tutorial_url} /> : <a className="button wb-warm" href="#training-work">查看试做要求 <ArrowRight size={15} /></a>
            : <Link className="button wb-warm" href="/register">注册并进入培训 <ArrowRight size={15} /></Link>}
          {account && config.rubric_url && <External url={config.rubric_url}>查看验收原则</External>}
        </div>
      </div>
      <FrameCompare />
    </section>
    <ConceptGallery />
    {account && <>
      <CourseResources config={config} />
      <div className="wb-columns wb-section" id="training-work">
        <div className="wb-stack">
          <section className="wb-panel"><h2>试做要求</h2>
            {referral && <p className="meta">招募核对编号 <span className="mono">{referralLabel(account.id)}</span></p>}
            <p className="verbatim">{config.tutorial}</p>
            {account.bonus_until && <p className="notice info">新人奖励 {money(account.bonus_cents)}，首次有效提交截止 {dateTime(account.bonus_until)}（北京时间）。</p>}
            {training?.status === "rework" && training.rework_until && <p className="notice warning">奖励补交截止 {dateTime(training.rework_until)}。超过时限仍可提交试做。</p>}
            {training?.status === "approved" && <Link className="button" href="/?view=tasks">去任务大厅 <ArrowRight size={16} /></Link>}
            {training?.status === "pending" && <p className="notice info">试做已提交，请等待人工审核。</p>}
          </section>
          {(!training || training.status === "rework") && <DeliveryForm action={submitTraining} label={training ? "补交试做" : "提交试做"} />}
        </div>
        <aside className="wb-stack">
          <section className="wb-panel"><h2>交付格式</h2><DeliveryRules rubric={config.rubric_url} />
            <details><summary>提交前自检</summary><ul>
              <li>确认原片和工程素材有权使用。</li>
              <li>核对起止帧、镜头、角色动作和比例。</li>
              <li>逐帧检查最后一秒，排除黑帧、错位和卡顿。</li>
            </ul></details>
          </section>
          <DeliveryHistory records={records} />
        </aside>
      </div>
    </>}
  </>;
}
