"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { saveLessonTag } from "@/app/lesson-actions";
import { lessonCode, matchesLesson, tagName, type Lesson } from "@/lib/mistakes";
import { WorkspaceDialog } from "./WorkspaceDialog";

type Props = { lessons: Lesson[]; tags: string[]; item?: Lesson };

export function LessonTagEditor(props: Props) {
  const [open, setOpen] = useState(false);
  return <WorkspaceDialog title="添加标签" label={<><Plus size={15} />添加标签</>} triggerClassName="button secondary ml-add-tag"
    onOpen={() => setOpen(true)} onClose={() => setOpen(false)}>
    {open && <TagForm {...props} />}
  </WorkspaceDialog>;
}

function TagForm({ lessons, tags, item }: Props) {
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<number[]>(item ? [item.n] : []);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const tag = tagName(name);
  const choices = item ? [item] : lessons;
  const shown = choices.filter(s => matchesLesson(s, query));
  const assigned = (value: string) => choices.filter(s => s.tags?.includes(value)).map(s => s.n);
  const current = assigned(tag);
  const add = selected.filter(n => !current.includes(n));
  const remove = current.filter(n => !selected.includes(n));

  function changeName(value: string) {
    setName(value);
    setError("");
    if (tagName(value) !== tag) {
      setSelected(item ? [item.n] : [...new Set([...add, ...assigned(tagName(value))])]);
    }
  }

  return <form className="ml-tag-form" onSubmit={async event => {
    event.preventDefault();
    const dialog = event.currentTarget.closest("dialog");
    setPending(true);
    setError("");
    try {
      const result = await saveLessonTag(tag, add, remove);
      if (result.error) setError(result.error);
      else dialog?.close();
    } catch {
      setError("标签未能保存，请重试。");
    } finally {
      setPending(false);
    }
  }}>
    <fieldset disabled={pending}>
      <label>标签名称<input required maxLength={16} value={name} placeholder="输入新标签，最多 16 个字"
        onChange={event => changeName(event.target.value)} /></label>
      {!!tags.length && <div className="ml-row ml-tag-options" aria-label="已有标签">
        {tags.map(t => <button type="button" key={t} aria-pressed={t === tag} onClick={() => changeName(t)}>{t}</button>)}
      </div>}
      {!item && <label>关联问题（已选 {selected.length}）<input type="search" value={query}
        placeholder="搜索题号或关键词" onChange={event => setQuery(event.target.value)} /></label>}
      <div className="ml-tag-choices">
        {shown.map(s => <label key={s.n}>
          <input type="checkbox" checked={selected.includes(s.n)} onChange={event =>
            setSelected(event.target.checked ? [...selected, s.n] : selected.filter(n => n !== s.n))} />
          <span>{lessonCode(s.n)} · {s.title}</span>
        </label>)}
        {!shown.length && <small>没有符合条件的问题</small>}
      </div>
      <small>保存后所有访客可见。取消勾选可移除该问题的标签。</small>
      {error && <p role="alert" className="notice error">{error}</p>}
      <button className="button" disabled={!tag || !(add.length || remove.length)}>
        {pending ? "保存中…" : remove.length ? `保存修改（移除 ${remove.length} 项）` : "保存标签"}
      </button>
    </fieldset>
  </form>;
}
