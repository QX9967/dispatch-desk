"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronDown, Search } from "lucide-react";
import { useEffect, useState } from "react";
import manual from "@/lib/help-manual.json";
import { PageHeading } from "./Primitives";
import { WorkspaceDialog } from "./WorkspaceDialog";
import "./help.css";

type Question = typeof manual[number]["questions"][number];
const totalQuestions = manual.reduce((count, topic) => count + topic.questions.length, 0);
const quickLinks = [
  ["白模越播越快", "Q001"], ["全程固定错位", "Q003"], ["改好又恢复", "Q037"],
  ["手臂抽动", "Q040"], ["片尾黑帧", "Q059"], ["穿模与道具", "Q084"],
];

function matches(item: Question, terms: string[]) {
  const text = [item.id, item.kind, item.question, item.answer, item.steps, item.sources, item.image?.caption].join(" ").toLowerCase();
  return terms.every(term => text.includes(term));
}

function HelpQuestion({ item, open }: { item: Question; open: boolean }) {
  const path = "/workbench/help/" + item.id.toLowerCase() + ".webp";
  return <details className="help-question" id={item.id} open={open}>
    <summary>
      <span className="help-code">{item.id}</span><strong>{item.question}</strong><ChevronDown size={17} aria-hidden="true" />
    </summary>
    <div className="help-answer">
      <p>{item.answer}</p>
      <div><h3>操作步骤</h3><p>{item.steps}</p></div>
      {item.image && <figure>
        <Image src={path} alt={item.image.caption} width={item.image.width} height={item.image.height} unoptimized />
        <figcaption>{item.image.caption}</figcaption>
        <WorkspaceDialog title={item.id + " 配图"} label="放大配图" secondary>
          <Image src={path} alt={item.image.caption} width={item.image.width} height={item.image.height} unoptimized />
        </WorkspaceDialog>
      </figure>}
      <p className="meta">{item.kind} · {item.sources} · 本手册第 {item.page} 页</p>
    </div>
  </details>;
}

export function HelpView() {
  const [query, setQuery] = useState("");
  useEffect(() => {
    function openQuestion() {
      const question = document.getElementById(window.location.hash.slice(1));
      if (question instanceof HTMLDetailsElement) question.open = true;
    }
    openQuestion();
    window.addEventListener("hashchange", openQuestion);
    return () => window.removeEventListener("hashchange", openQuestion);
  }, []);
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const visible = manual.map(topic => ({
    ...topic,
    questions: terms.some(term => topic.title.toLowerCase().includes(term)) && terms.length === 1 ? topic.questions :
      topic.questions.filter(item => matches(item, terms)),
  })).filter(topic => topic.questions.length > 0);
  const resultCount = visible.reduce((count, topic) => count + topic.questions.length, 0);

  return <>
    <PageHeading title="使用帮助" description="白模制作返修图文问答手册"
      aside={<Link className="button secondary" href="/support?type=feedback">功能反馈</Link>} />
    <section className="wb-panel help-controls" aria-label="查找问答">
      <label className="help-search"><span><Search size={17} aria-hidden="true" />搜索问答</span>
        <input type="search" value={query} onChange={event => setQuery(event.target.value)}
          placeholder="输入问题、关键词或编号，如 Q037" />
      </label>
      <div className="row-head help-result-head">
        <p className="meta" aria-live="polite">{terms.length ? `找到 ${resultCount} 条问答` : `共 ${totalQuestions} 条问答 · ${manual.length} 个主题`}</p>
        {visible.length > 0 && <Link className="button secondary" href="/support">没找到答案？提交工单</Link>}
      </div>
      {!terms.length && <div className="help-quick" aria-label="按现象速查">
        {quickLinks.map(([label, id]) => <a className="button secondary" key={id} href={"#" + id} onClick={() => {
          const question = document.getElementById(id);
          if (question instanceof HTMLDetailsElement) question.open = true;
        }}>{label}</a>)}
      </div>}
    </section>
    {visible.length ? <div className="help-layout">
      <nav className="wb-panel help-topics" aria-label="手册主题">
        <h2>按主题浏览</h2>
        {visible.map(topic => <a href={"#help-" + topic.id} key={topic.id}><span>{topic.title}</span><small>{topic.questions.length}</small></a>)}
      </nav>
      <div className="help-content">
        {visible.map(topic => <section key={topic.id} id={"help-" + topic.id} className="wb-panel help-topic">
          <h2>{topic.title}</h2>
          {topic.questions.map(item => <HelpQuestion key={item.id} item={item} open={terms.length > 0 || item.id === "Q001"} />)}
        </section>)}
      </div>
    </div> : <section className="wb-panel">
      <h2>没有找到匹配的问答</h2>
      <p>换一个关键词，或提交工单向客服描述问题。</p>
      <div><Link className="button" href="/support">提交工单</Link></div>
    </section>}
  </>;
}
