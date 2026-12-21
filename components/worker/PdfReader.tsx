"use client";

import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

const gap = 12;
const error = <p className="wb-manual-message" role="alert">手册加载失败，请用上方的“打开原文”阅读。</p>;

export default function PdfReader({ source }: { source: string }) {
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({width: 0, height: 0});
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [ratio, setRatio] = useState(Math.SQRT2);
  const sheetWidth = Math.round(Math.min(size.width, 900) * zoom / 100);
  const stride = Math.ceil(sheetWidth * ratio) + gap;
  const visiblePages = Math.ceil(size.height / stride);
  const position = useRef(0);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({width: Math.floor(width), height: Math.ceil(height)});
    });
    observer.observe(viewport.current!);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    viewport.current!.scrollTop = position.current * stride;
  }, [stride]);

  function jump(target: number) {
    viewport.current?.scrollTo({ top: (target - 1) * stride, left: 0 });
  }

  return <div className="wb-reader">
    <div className="wb-reader-controls">
      <div>
        <button aria-label="上一页" disabled={page <= 1} onClick={() => jump(page - 1)}><ChevronLeft size={18} /></button>
        <span aria-live="polite">{count ? `${page} / ${count}` : "…"} 页</span>
        <button aria-label="下一页" disabled={page >= count} onClick={() => jump(page + 1)}><ChevronRight size={18} /></button>
      </div>
      <div>
        <button aria-label="缩小" disabled={zoom <= 75} onClick={() => setZoom(zoom - 25)}><Minus size={17} /></button>
        <button aria-label="恢复默认缩放" title="恢复默认缩放" onClick={() => setZoom(100)}>{zoom}%</button>
        <button aria-label="放大" disabled={zoom >= 250} onClick={() => setZoom(zoom + 25)}><Plus size={17} /></button>
      </div>
    </div>
    <div ref={viewport} className="wb-reader-viewport" role="region" tabIndex={0} aria-label="规章手册正文"
      onScroll={({currentTarget: el}) => {
        if (!count) return;
        position.current = Math.max(0, el.scrollTop / stride);
        const bottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
        setPage(bottom ? count : Math.min(count, Math.floor(position.current + 0.1) + 1));
      }}>
      <Document suspense={false} file={source} loading={<p className="wb-manual-message" role="status">正在加载手册…</p>}
        error={error} onLoadSuccess={pdf => setCount(pdf.numPages)}>
        {/* The manual uses uniform pages. Reserve the full scroll range but keep only nearby canvases. */}
        {sheetWidth > 0 && Array.from({length: count}, (_, index) => {
          const number = index + 1;
          const marginBottom = number === count ? Math.max(gap, size.height - stride + gap) : gap;
          return <div className="wb-manual-sheet" key={number} style={{ width: sheetWidth, height: stride - gap, marginBottom }}>
            {number >= page - 1 && number <= page + visiblePages && <Page pageNumber={number} width={sheetWidth}
              suspense={false} onLoadSuccess={sheet => {
                if (number === 1) setRatio(sheet.originalHeight / sheet.originalWidth);
              }}
              devicePixelRatio={Math.min(2, window.devicePixelRatio, 2400 / sheetWidth)}
              renderAnnotationLayer={false} loading={null} error={error} />}
          </div>;
        })}
      </Document>
    </div>
  </div>;
}
