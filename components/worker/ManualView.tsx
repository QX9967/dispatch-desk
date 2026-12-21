"use client";

import dynamic from "next/dynamic";
import { ExternalLink } from "lucide-react";
import "./manual.css";

const PdfReader = dynamic(() => import("./PdfReader"), {
  ssr: false,
  loading: () => <p role="status" className="wb-manual-message">正在打开手册…</p>,
});

const source = "/workbench/acceptance-manual.pdf";

export function ManualView() {
  return <section className="wb-manual" aria-labelledby="manual-title">
    <div className="row-head">
      <h1 id="manual-title">验收原则（含不合格案例）</h1>
      <a className="wb-text-link" href={source} target="_blank" rel="noopener noreferrer">
        打开原文 <ExternalLink size={15} aria-hidden="true" />
      </a>
    </div>
    <PdfReader source={source} />
  </section>;
}
