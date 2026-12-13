"use server";

import { randomUUID } from "node:crypto";
import { run, type Result } from "@/lib/action-result";
import { currentAccount, requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { field, InputError, optionalUrl } from "@/lib/input";
import { courseAgreement, courseDraft, courseVersion, liveCourse } from "@/lib/platform-course";
import { defaultSlides, defaultTools, missingCourseRequirements, operatingSystems, practiceFiles, type CourseContent } from "@/lib/course-content";
import { assetFiles, discardUnstoredAssets, storeAssets } from "@/lib/platform-assets";
import { auditPlatform } from "@/lib/platform-audit";

const where = "/admin?view=training";

export async function acceptCourseAgreement(accountId: string, version: number, agreed: boolean, displayed: string) {
  const actor = await currentAccount();
  if (!actor || actor.id !== accountId || actor.role === "customer") return { error: "登录状态已变更，请刷新后重试。" };
  if (agreed !== true) return { error: "请先勾选同意协议。" };
  if (!Number.isSafeInteger(version) || version < 1 || version > 2147483647) return { error: "课程版本无效。" };
  const course = actor.role === "admin" ? await courseVersion(version) : await liveCourse();
  if (!course || course.version !== version || !displayed || displayed !== await courseAgreement(course.content)) return { error: "课程已更新，请刷新后重新查看协议。" };
  await (await db()).query(`INSERT INTO course_agreement_acceptances(account_id,course_version,agreement_text)
    VALUES ($1,$2,$3) ON CONFLICT (account_id,course_version) DO UPDATE
    SET agreement_text=excluded.agreement_text,accepted_at=now()`, [actor.id, course.version, displayed]);
  return { files: practiceFiles(course.content) };
}

async function validateCourseUploads(assets: ReturnType<typeof assetFiles>) {
  const video = assets.get("tutorial_file")?.file;
  if (video) {
    const header = Buffer.from(await video.slice(0,12).arrayBuffer());
    if (!["ftyp","moov","mdat","wide","free"].includes(header.toString("ascii",4,8))) {
      throw new InputError("教程视频须为可播放的 MP4 文件");
    }
  }
  const model = assets.get("model_file")?.file;
  if (model) {
    const header = Buffer.from(await model.slice(0, 7).arrayBuffer());
    if (header.toString("ascii") !== "BLENDER" && !["28b52ffd", "1f8b"].some(prefix => header.toString("hex").startsWith(prefix))) {
      throw new InputError("通用模型须为 Blender 工程文件");
    }
  }
  const rubric = assets.get("rubric_file")?.file;
  if (rubric && !(await rubric.slice(0, 1024).text()).includes("%PDF-")) throw new InputError("验收文档须为 PDF 文件");
  const practice = assets.get("practice_file")?.file;
  if (practice) {
    const header = Buffer.from(await practice.slice(0,4).arrayBuffer());
    if (!header.equals(Buffer.from([0x50,0x4b,0x03,0x04]))) throw new InputError("练习素材须为包含文件的 ZIP 压缩包");
  }
}

export async function saveCourseDraft(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const sql = await db();
    const token = field(data, "revision", "草稿版本", 36);
    const title = field(data, "title", "课程名称", 100);
    const intro = field(data, "intro", "课程简介", 1200);
    const tutorial = field(data, "tutorial", "试做要求", 2500);
    const agreement = field(data, "agreement", "素材使用与免责协议", 2500).replace(/\r\n/g, "\n");
    const urls = {
      tutorial_url: optionalUrl(data,"tutorial_url","教程视频链接"),
      practice_url: optionalUrl(data,"practice_url","练习素材链接"),
      model_url: optionalUrl(data,"model_url","通用模型链接"),
      rubric_url: optionalUrl(data,"rubric_url","验收文档链接"),
    };
    const tools = defaultTools.map((_, i) => ({
      name: field(data,`tool_name_${i}`,"工具名称",60),
      description: field(data,`tool_description_${i}`,"工具用途",160),
      downloads: Object.fromEntries(Object.entries(operatingSystems).map(([key, label]) =>
        [key,optionalUrl(data,`tool_${key}_${i}`,label+" 官方获取页")])),
    }));
    const slideCopy = defaultSlides.map((_, i) => ({
      title: field(data,`slide_title_${i}`,"配图标题",100),
      text: field(data,`slide_text_${i}`,"配图说明",800),
      alt: field(data,`slide_alt_${i}`,"图片描述",120),
    }));
    const assets = assetFiles(data, [
      ["tutorial_file",["mp4"]], ["practice_file",["zip"]], ["model_file",["blend"]], ["rubric_file",["pdf"]],
      ...defaultSlides.map((_, i) => [`slide_file_${i}`,["png","jpg","jpeg","webp"]] as const),
    ]);
    await validateCourseUploads(assets);
    const stored: string[] = [];
    await sql.transaction(async tx => {
      // Both editing and publishing serialize on the settings row, including creation of the first draft.
      await tx.query("SELECT id FROM settings WHERE id=1 FOR UPDATE");
      const draft = await courseDraft(tx);
      const live = await liveCourse(tx);
      if (token !== (draft?.revision ?? String(live?.version))) throw new InputError("课程草稿已更新，请重新打开后编辑");
      const former = draft?.content ?? live?.content;
      const files = await storeAssets(tx, assets, "course", stored);
      const content: CourseContent = {
        title, intro, tutorial, agreement, tools,
        tutorial_url: files.get("tutorial_file") ?? urls.tutorial_url ?? (data.get("keep_tutorial_url") === "yes" ? former?.tutorial_url : null) ?? null,
        practice_url: files.get("practice_file") ?? urls.practice_url ?? (data.get("keep_practice_url") === "yes" ? former?.practice_url : null) ?? null,
        model_url: files.get("model_file") ?? urls.model_url ?? (data.get("keep_model_url") === "yes" ? former?.model_url : null) ?? null,
        rubric_url: files.get("rubric_file") ?? urls.rubric_url ?? (data.get("keep_rubric_url") === "yes" ? former?.rubric_url : null) ?? null,
        slides: slideCopy.map((copy,i) => ({...copy,image:files.get(`slide_file_${i}`) ?? former?.slides?.[i]?.image ?? defaultSlides[i].image})),
      };
      await tx.query(`INSERT INTO course_draft(id,revision,content,edited_by) VALUES(1,$1,$2,$3)
        ON CONFLICT (id) DO UPDATE SET revision=excluded.revision,content=excluded.content,edited_by=excluded.edited_by,edited_at=now()`,
      [randomUUID(),JSON.stringify(content),actor.id]);
      await auditPlatform(tx, actor.id, "保存课程草稿", title);
    }).catch(async error => { await discardUnstoredAssets(sql,stored); throw error; });
    return where + (data.get("intent") === "preview" ? "&item=draft" : "&done=saved");
  });
}

export async function publishCourseDraft(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const note = field(data,"note","发布说明",1000);
    const token = field(data,"revision","草稿版本",36);
    const version = await (await db()).transaction(async tx => {
      await tx.query("SELECT id FROM settings WHERE id=1 FOR UPDATE");
      const draft = await courseDraft(tx);
      if (!draft || draft.revision !== token) throw new InputError("草稿已变更，请重新核对发布内容");
      const version = ((await liveCourse(tx))?.version ?? 0) + 1;
      const content = draft.content;
      const missing = missingCourseRequirements(content);
      if (missing.length) throw new InputError("发布前请补齐：" + missing.join("、"));
      await tx.query("INSERT INTO course_versions(version,content,note,published_by) VALUES($1,$2,$3,$4)",
        [version,JSON.stringify(content),note,actor.id]);
      await tx.query("UPDATE settings SET tutorial=$1,tutorial_url=$2,practice_url=$3,rubric_url=$4 WHERE id=1",
        [content.tutorial,content.tutorial_url,content.practice_url,content.rubric_url]);
      await tx.query("DELETE FROM course_draft WHERE id=1");
      await auditPlatform(tx,actor.id,"发布课程",`V${version} · ${content.title}`,note);
      return version;
    });
    return where + "&item=" + version + "&done=published";
  });
}
