import Link from "next/link";
import { BookOpen, FilePenLine } from "lucide-react";
import { publishCourseDraft, saveCourseDraft } from "@/app/platform-course-actions";
import { ActionForm } from "@/components/ActionForm";
import { Empty, Status } from "@/components/Records";
import { TrainingView } from "@/components/worker/TrainingView";
import type { Account } from "@/lib/auth";
import { defaultSlides, defaultTools, missingCourseRequirements, operatingSystems, toolDownloads, type CourseContent, type ToolSystem } from "@/lib/course-content";
import { canStaff } from "@/lib/platform-access";
import { courseDraft, courseVersion, courseVersions, liveCourse, type CourseDraft } from "@/lib/platform-course";
import { dateTime } from "@/lib/records";
import { adminHref } from "./AdminShell";
import { AdminHeading, AdminPages, AdminTable, Back } from "./AdminPrimitives";

const coursePath = (item?: string) => adminHref("training", { item });
const resourceFields = [
  { key: "tutorial", label: "全流程教程", file: ".mp4" }, { key: "practice", label: "练习素材", file: ".zip" },
  { key: "model", label: "通用模型", file: ".blend" }, { key: "rubric", label: "验收文档", file: ".pdf" },
] as const;

function CourseEditor({ content, revision }: { content: CourseContent; revision: string }) {
  return <>
    <Back href={coursePath()} />
    <AdminHeading title="编辑课程草稿" />
    <section className="surface adm-card">
      <ActionForm action={saveCourseDraft} className="work-form">
        <input type="hidden" name="revision" value={revision} />
        <label>课程名称<input name="title" maxLength={100} required defaultValue={content.title} /></label>
        <label>课程简介<textarea name="intro" rows={3} maxLength={1200} required defaultValue={content.intro} /></label>
        <label>试做要求<textarea name="tutorial" rows={6} maxLength={2500} required defaultValue={content.tutorial} /></label>
        <label>素材使用说明<textarea name="agreement" rows={3} maxLength={2500} defaultValue={content.agreement} /></label>
        <h2>课程资源</h2>
        {resourceFields.map(({key,label,file}) => {
          const url = content[`${key}_url`];
          const uploaded = url?.startsWith("/media/");
          return <div key={key} className="form-grid">
            <label>{label}链接<input name={key+"_url"} type="url" maxLength={2000} defaultValue={uploaded ? "" : url ?? ""} /></label>
            <label>{label}文件<input name={key+"_file"} type="file" accept={file} /></label>
            {uploaded && <><input type="hidden" name={"keep_"+key+"_url"} value="yes" /><p className="form-note">已上传文件，填写新链接或上传文件即可替换。</p></>}
          </div>;
        })}
        <h2>制作工具</h2>
        <p className="form-note">填写各系统的官方获取页。厂商没有提供对应版本时，将该项留空。</p>
        {(content.tools ?? defaultTools).map((tool,i) => <details className="surface adm-card" key={i}>
          <summary>{tool.name}</summary>
          <div className="form-grid">
            <label>工具名称<input name={`tool_name_${i}`} defaultValue={tool.name} maxLength={60} required /></label>
            <label>用途<input name={`tool_description_${i}`} defaultValue={tool.description} maxLength={160} required /></label>
          </div>
          <div className="form-grid three">{Object.entries(operatingSystems).map(([key,label]) =>
            <label key={key}>{label} 官方获取页<input name={`tool_${key}_${i}`} defaultValue={toolDownloads(tool)[key as ToolSystem] ?? ""} maxLength={2000} type="url" /></label>)}</div>
        </details>)}
        <h2>课程配图</h2>
        {(content.slides ?? defaultSlides).map((slide,i) => <details className="surface adm-card" key={i}>
          <summary>{slide.title}</summary>
          <label>配图标题<input name={`slide_title_${i}`} defaultValue={slide.title} maxLength={100} required /></label>
          <label>配图说明<textarea name={`slide_text_${i}`} defaultValue={slide.text} rows={2} maxLength={800} required /></label>
          <div className="form-grid">
            <label>图片描述<input name={`slide_alt_${i}`} defaultValue={slide.alt} maxLength={120} required /></label>
            <label>替换图片<input name={`slide_file_${i}`} type="file" accept=".png,.jpg,.jpeg,.webp" /></label>
          </div>
        </details>)}
        <p className="form-note">此表单的文件总大小上限为 100 MB。发布后成员将看到新版本。</p>
        <div className="actions"><button className="button secondary" name="intent" value="draft">保存草稿</button>
          <button className="button" name="intent" value="preview">保存并预览</button></div>
      </ActionForm>
    </section>
  </>;
}

function ReleaseForm({ draft, canRelease }: { draft: CourseDraft; canRelease: boolean }) {
  const missing = missingCourseRequirements(draft.content);
  if (missing.length) return <p className="notice warning">补齐{missing.join("、")}后才能发布。</p>;
  if (!canRelease) return null;
  return <ActionForm action={publishCourseDraft} className="work-form">
    <input type="hidden" name="revision" value={draft.revision} />
    <label>发布说明<textarea name="note" rows={2} maxLength={1000} required placeholder="简述本次课程调整" /></label>
    <button className="button">发布课程</button>
  </ActionForm>;
}

export async function CourseDesk({ account, item, page }: { account: Account; item?: string; page: number }) {
  const [live,draft] = await Promise.all([liveCourse(),courseDraft()]);
  const canEdit = canStaff(account,"edit");
  const canRelease = canStaff(account,"release");
  if (!live) return <Empty>课程版本尚未初始化。</Empty>;
  if (item === "edit" && canEdit) return <CourseEditor content={draft?.content ?? live.content} revision={draft?.revision ?? String(live.version)} />;
  if (item === "draft" || (item && /^\d{1,8}$/.test(item))) {
    const preview = item === "draft" ? draft : await courseVersion(Number(item));
    return <>
      <Back href={coursePath()}>返回培训资源</Back>
      <AdminHeading title={item === "draft" ? "课程草稿预览" : "培训课程 V" + item} summary={"成员端预览 · " + (preview?.content.title ?? "")}>
        {item === "draft" && canEdit && <Link href={coursePath("edit")} className="button secondary">继续编辑</Link>}
      </AdminHeading>
      {!preview ? <Empty>没有找到这个课程版本。</Empty> : <>
        {item === "draft" && draft && <ReleaseForm draft={draft} canRelease={canRelease} />}
        {"note" in preview && <section className="surface adm-card"><h2>发布记录</h2><p>{preview.note}</p><p className="meta">{dateTime(preview.published_at)} {preview.publisher ?? ""}</p></section>}
        <div className="adm-section"><TrainingView preview courseOverride={preview.content} version={"version" in preview ? preview.version : undefined} /></div>
      </>}
    </>;
  }
  const { rows, more } = await courseVersions(page);
  const missingLive = missingCourseRequirements(live.content);
  return <>
    <AdminHeading title="培训资源" summary="管理新人课程、练习素材和验收文档。">
      {canEdit && <Link className="button" href={coursePath("edit")}><FilePenLine size={16} aria-hidden="true" />{draft ? "编辑草稿" : "新建草稿"}</Link>}
    </AdminHeading>
    <div className="adm-grid">
      <article className="surface adm-card"><div className="adm-section-title"><h2>{live.content.title}</h2><Status value="approved" label={"已发布 V"+live.version} /></div>
        <p>{live.content.intro}</p><p className="meta">发布于 {dateTime(live.published_at)}</p>
        {missingLive.length > 0 && <p className="notice warning">当前版本缺少{missingLive.join("、")}。请在草稿中补齐后发布新版本。</p>}
        <div><Link className="button secondary" href={coursePath(String(live.version))}><BookOpen size={16} aria-hidden="true" />预览当前课程</Link></div>
      </article>
      <article className="surface adm-card"><h2>课程草稿</h2>{draft ? <>
        <p>{draft.content.title}</p><p className="meta">{draft.editor} · {dateTime(draft.edited_at)}</p>
        <div><Link className="button secondary" href={coursePath("draft")}>预览草稿</Link></div>
        <ReleaseForm draft={draft} canRelease={canRelease} />
      </> : <p className="meta">当前暂无草稿。</p>}</article>
    </div>
    <section className="adm-section"><div className="adm-section-title"><h2>版本记录</h2></div>
      <AdminTable label="课程版本" empty="暂无课程版本。" columns={["版本","发布内容","发布人","发布时间","操作"]}
        rows={rows.map(row => ({id:String(row.version),cells:["V"+row.version,row.note,row.publisher ?? "系统",dateTime(row.published_at),
          <Link className="adm-link" href={coursePath(String(row.version))}>预览</Link>]}))} />
      <AdminPages view="training" params={{}} page={page} more={more} />
    </section>
  </>;
}
