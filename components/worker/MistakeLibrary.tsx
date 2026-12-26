"use client";

import { ArrowLeft, ChevronRight, FileText, Film, Search, Star } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { saveLessonMark } from "@/app/lesson-actions";
import { topics as categories, favorite, lessonCode, matchesLesson, validMark, type Lesson, type Mark } from "@/lib/mistakes";
import { ExampleViewer } from "./ExampleViewer";
import { LessonTagEditor } from "./LessonTagEditor";
import { PageHeading } from "./Primitives";
import "./mistakes.css";

const topics = ["全部", ...categories];
const guestKey = "dispatch:guest:lessons";
const home = "/?view=mistakes";

function useMarks(lessons: Lesson[], initial: Mark[] | null) {
  const [marks, setMarks] = useState(initial ?? []);
  const [pending, setPending] = useState<Mark[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (initial) return;
    try {
      const saved = JSON.parse(localStorage.getItem(guestKey) || "[]");
      if (Array.isArray(saved)) setMarks(saved.filter(m => m && validMark(lessons, m)));
    } catch {
      setError("无法读取此浏览器的收藏和自检记录。");
    }
  }, [initial, lessons]);

  function control(question: number, mark: number) {
    const same = (m: Mark) => m.question === question && m.mark === mark;
    const checked = marks.some(same);
    const entry = { question, mark };
    const add = (list: Mark[]) => [...list, entry];
    const remove = (list: Mark[]) => list.filter(m => !same(m));
    async function toggle() {
      const update = checked ? remove : add;
      setError("");
      setMarks(update);
      try {
        if (initial) {
          setPending(add);
          await saveLessonMark(question, mark, !checked);
        } else {
          localStorage.setItem(guestKey, JSON.stringify(update(marks)));
        }
      } catch {
        setMarks(checked ? add : remove);
        setError("未能保存本次更改，请稍后重试。");
      } finally {
        setPending(remove);
      }
    }
    return { checked, disabled: pending.some(same), toggle };
  }
  return { control, error };
}

export function MistakeLibrary({ lessons, initialMarks, admin }: { lessons: Lesson[]; initialMarks: Mark[] | null; admin: boolean }) {
  const params = useSearchParams();
  const item = lessons.find(s => s.n === Number(params.get("item")));
  const [query, setQuery] = useState(params.get("search") ?? "");
  const [topic, setTopic] = useState("全部");
  const tags = Array.from(new Set(lessons.flatMap(s => s.tags ?? []))).sort((a,b) => a.localeCompare(b, "zh-CN"));
  const [tag, setTag] = useState("");
  const activeTag = tags.includes(tag) ? tag : "";
  const editor = admin && <LessonTagEditor lessons={lessons} tags={tags} item={item} />;
  const [starred, setStarred] = useState(false);
  const { control, error } = useMarks(lessons, initialMarks);
  const listScroll = useRef(0);
  const previous = useRef(item?.n);

  useLayoutEffect(() => {
    if (previous.current === item?.n) return;
    const last = previous.current;
    previous.current = item?.n;
    window.scrollTo(0, item ? 0 : listScroll.current);
    const target = item ? ".ml-detail h1" : '.ml-card a[href$="item=' + last + '"]';
    document.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
  }, [item?.n]);

  function star(n: number, labeled = false) {
    const { checked, disabled, toggle } = control(n, favorite);
    return <button className={labeled ? "button secondary ml-star" : "wb-icon ml-star"} disabled={disabled}
      aria-label={(checked ? "取消收藏 " : "收藏 ") + lessonCode(n)} aria-pressed={checked} onClick={toggle}>
      <Star size={18} fill={checked ? "currentColor" : "none"} />{labeled && (checked ? "已收藏" : "收藏")}
    </button>;
  }
  const notice = error && <p className="notice error" role="alert">{error}</p>;
  if (item) {
    const code = lessonCode(item.n);
    const index = Number(params.get("example")) - 1;
    return <div className="ml-detail">
      <div className="ml-row ml-trail">
        <button className="plain" onClick={() => {
          if (window.history.state?.fromLibrary) window.history.back();
          else window.history.replaceState(null, "", home);
        }}><ArrowLeft size={16} />常见错误</button>
        <ChevronRight size={14} />{item.topic}<ChevronRight size={14} />{code}
        {star(item.n, true)}
      </div>
      <h1 tabIndex={-1}>{item.title}</h1>
      {(admin || !!item.tags?.length) && <div className="ml-row ml-tags ml-detail-tags">
        {item.tags?.map(t => <span key={t}>{t}</span>)}{editor}
      </div>}
      {notice}
      <div className="ml-columns">
        {item.cases.length ? <ExampleViewer lesson={item} index={item.cases[index] ? index : 0} choose={i => {
          window.history.replaceState({ fromLibrary: window.history.state?.fromLibrary }, "", home + "&item=" + item.n + "&example=" + (i + 1));
        }} /> : <section className="wb-panel ml-text">
          <FileText size={32} /><h2>{item.short}</h2><p>{item.answer}</p>
          <small>本题暂时没有可展示的教学视频。</small>
        </section>}
        <section className="wb-panel ml-remedy">
          <h2>怎么改</h2>
          {!!item.cases.length && <p>{item.answer}</p>}
          <ol>{item.steps.map(step => <li key={step}>{step}</li>)}</ol>
          <fieldset>
            <legend>提交前自检</legend>
            {item.check.map((text, i) => {
              const { checked, disabled, toggle } = control(item.n, i);
              return <label key={text}><input type="checkbox" checked={checked} disabled={disabled} onChange={toggle} />{text}</label>;
            })}
          </fieldset>
          <small>{initialMarks ? "收藏和自检记录随账号保存。" : "访客的收藏和自检记录保存在此浏览器中。"}</small>
          <div className="ml-row">
            {!!item.manual && <a className="wb-text-link" href={`/workbench/acceptance-manual.pdf#page=${item.manual}`}
              target="_blank" rel="noopener">验收手册第 {item.manual} 页 <ChevronRight size={14} /></a>}
            {item.n <= 86 && <Link className="wb-text-link" href={"/?view=help#" + code}>相关问答 {code} <ChevronRight size={14} /></Link>}
          </div>
        </section>
      </div>
    </div>;
  }

  const visible = lessons.filter(s => (topic === "全部" || s.topic === topic)
    && (!activeTag || s.tags?.includes(activeTag))
    && (!starred || control(s.n, favorite).checked) && matchesLesson(s, query));

  return <div className="ml-library">
    <PageHeading title="常见错误" description="按涉及作业数排序，打开问题查看案例和修改步骤。" aside={
      <div className="ml-row ml-tools">
        <label><Search size={17} /><input type="search" aria-label="搜索常见错误" placeholder="搜问题、标签、题号…" value={query}
          onChange={e => setQuery(e.target.value)} /></label>
        <button className="button secondary" aria-pressed={starred} onClick={() => setStarred(!starred)}>
          <Star size={17} fill={starred ? "currentColor" : "none"} />我的收藏
        </button>
      </div>
    } />
    {notice}
    <div className="ml-row ml-filter">
      <div className="ml-pills" role="group" aria-label="问题分类">
        {topics.map(t => <button key={t} aria-pressed={topic === t} onClick={() => setTopic(t)}>{t}</button>)}
      </div>
      {editor}
      <span role="status">{visible.length} 个问题</span>
    </div>
    {!!tags.length && <div className="ml-row ml-tag-options ml-tag-filter" role="group" aria-label="按标签筛选">
      <button aria-pressed={!activeTag} onClick={() => setTag("")}>全部标签</button>
      {tags.map(t => <button key={t} aria-pressed={t === activeTag} onClick={() => setTag(t === activeTag ? "" : t)}>{t}</button>)}
    </div>}
    <div className="ml-grid">
      {visible.map(s => <article className="ml-card" key={s.n}>
        <a href={home + "&item=" + s.n} onClick={event => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
          event.preventDefault();
          listScroll.current = window.scrollY;
          window.history.pushState({ fromLibrary: true }, "", event.currentTarget.href);
        }}>
          <div className="ml-cover">
            {s.cover ? <img src={"/lesson-media/" + s.cover + "?catalog=2"} alt="" loading="lazy" /> : <FileText size={40} />}
            <span>{s.cases.length ? <><Film size={14} />{s.cases.length} 个案例</> : <><FileText size={14} />文字讲解</>}</span>
          </div>
          <div className="ml-info">
            <div className="ml-row"><b>{s.topic}</b>{lessonCode(s.n)}<ChevronRight size={16} /></div>
            <h3>{s.title}</h3>
            {!!s.tags?.length && <div className="ml-row ml-tags">{s.tags.map(t => <span key={t}>{t}</span>)}</div>}
          </div>
        </a>
        {star(s.n)}
      </article>)}
    </div>
    {!visible.length && <div className="wb-panel ml-empty">
      <Search size={26} /><h2>{starred && !query && topic === "全部" && !activeTag ? "还没有收藏的问题" : "没有符合条件的问题"}</h2>
      <button className="button secondary" onClick={() => { setStarred(false); setQuery(""); setTopic("全部"); setTag(""); }}>查看全部</button>
    </div>}
  </div>;
}
