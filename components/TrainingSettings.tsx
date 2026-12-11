import Link from "next/link";
import { updateSettings } from "@/app/actions";
import { amount, settings } from "@/lib/records";
import { ActionForm } from "./ActionForm";
import "./TrainingSettings.css";

export async function TrainingSettings() {
  const config = await settings();
  return <>
    <div className="page-heading">
      <div><h1>培训资源与客服设置</h1><p>管理新人培训页的下载、观看和验收链接。</p></div>
      <Link className="button secondary" href="/?view=training">预览新人培训</Link>
    </div>
    <ActionForm action={updateSettings} className="training-settings">
      <section className="surface body-section training-settings-group" aria-labelledby="training-resources">
        <h2 id="training-resources">课程资源</h2>
        <div className="form-grid">
          <label>练习素材链接
            <input type="url" name="practice_url" maxLength={2000} placeholder="https://" defaultValue={config.practice_url ?? ""} />
            <span className="form-note">学员可从「练习素材」下载压缩包或打开网盘链接。</span>
          </label>
          <label>全流程教程链接
            <input type="url" name="tutorial_url" maxLength={2000} placeholder="https://" defaultValue={config.tutorial_url ?? ""} />
            <span className="form-note">视频直链可在培训页播放，也支持跳转到播放页。</span>
          </label>
        </div>
        <label>验收文档链接<input type="url" name="rubric_url" maxLength={2000} placeholder="https://" defaultValue={config.rubric_url ?? ""} /></label>
        <label>试做要求<textarea name="tutorial" rows={4} maxLength={2500} required defaultValue={config.tutorial} /></label>
      </section>
      <section className="surface body-section training-settings-group" aria-labelledby="training-support">
        <h2 id="training-support">客服与新人奖励</h2>
        <label>客服微信号<input name="support_wechat" maxLength={100} defaultValue={config.support_wechat ?? ""} /></label>
        <div className="form-grid">
          <label>新人奖励（元，0 表示关闭）<input name="bonus" defaultValue={amount(config.bonus_cents)} inputMode="decimal" /></label>
          <label>注册后活动时长（小时）<input type="number" name="hours" min={1} max={720} required defaultValue={config.bonus_hours} /></label>
        </div>
        <p className="form-note">奖励规则随注册保存，调整仅影响之后注册的账号。</p>
      </section>
      <button className="button">保存设置</button>
    </ActionForm>
  </>;
}
