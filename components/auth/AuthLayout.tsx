import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Clapperboard, ClipboardCheck, LayoutGrid } from "lucide-react";
import type { ReactNode } from "react";
import "@/components/worker/theme.css";
import "./auth.css";

function AuthArtwork() {
  return <aside className="auth-studio" aria-labelledby="auth-studio-title">
    <div className="auth-studio-copy">
      <span>AI 视频白模实训</span>
      <h2 id="auth-studio-title">从试做到第一单</h2>
    </div>
    <div className="auth-studio-frame">
      <Image src="/workbench/frame-model.jpg" alt="白模训练画面中的人物与道具" fill sizes="(max-width: 780px) 1px, 42vw" loading="eager" />
    </div>
    <ol className="auth-steps" aria-label="开始接单的步骤">
      <li><Clapperboard size={17} aria-hidden="true" />新人培训</li>
      <li><ClipboardCheck size={17} aria-hidden="true" />试做审核</li>
      <li><LayoutGrid size={17} aria-hidden="true" />领取任务</li>
    </ol>
  </aside>;
}

export function AuthLayout({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <div className="auth-page">
    <header className="auth-header">
      <Link href="/" className="auth-brand"><Image src="/workbench/mark.png" width={44} height={42} alt="" />数渡</Link>
      <Link href="/" className="auth-back"><ArrowLeft size={16} aria-hidden="true" />返回任务大厅</Link>
    </header>
    <main className="auth-main">
      <AuthArtwork />
      <section className="auth-content wb-enter" aria-labelledby="auth-title">
        <div className="auth-content-head">
          <h1 id="auth-title">{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {children}
      </section>
    </main>
  </div>;
}
