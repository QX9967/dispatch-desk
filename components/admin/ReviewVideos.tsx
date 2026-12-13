"use client";

import { useEffect, useRef, useState } from "react";
import type { Clip } from "./archive-videos";

function Timeline({ tracks }: { tracks: Clip[] }) {
  const group = useRef<HTMLDivElement>(null);
  const [fps, setFps] = useState(30);
  const [time, setTime] = useState(0);
  const [error, setError] = useState("");
  const videos = () => Array.from(group.current?.querySelectorAll("video") ?? []);
  function align(position: number, source?: HTMLVideoElement, drift = 0.005) {
    setTime(position);
    for (const video of videos()) {
      if (video === source || !Number.isFinite(video.duration)) continue;
      const target = Math.min(position, video.duration);
      if (Math.abs(video.currentTime - target) > drift) video.currentTime = target;
    }
  }
  function pause() {
    for (const video of videos()) video.pause();
  }
  async function play() {
    const all = videos();
    if (all.some(video => !Number.isFinite(video.duration))) {
      setError("请等待视频加载，无法播放时可下载原包。");
      return;
    }
    setError("");
    align(all.some(video => video.ended) ? 0 : all[0].currentTime);
    try {
      await Promise.all(all.map(video => video.play()));
    } catch {
      pause();
      setError("无法同步播放，请检查视频格式或下载原包。");
    }
  }
  function step(direction: number) {
    pause();
    const all = videos();
    const end = Math.min(...all.map(video => video.duration));
    if (Number.isFinite(end)) align(Math.max(0, Math.min(end, all[0].currentTime + direction / fps)), undefined, 0);
  }

  return <div className="adm-stack" ref={group}>
    <div className="adm-evidence">
      {tracks.map(({name,url}, index) => <figure key={url}>
        <video className="adm-asset" controls playsInline preload="metadata" src={url} aria-label={name} muted={index > 0}
          onError={() => setError("部分视频无法播放，请换用浏览器支持的编码或下载原包。")}
          onSeeked={event => {
            const video = event.currentTarget;
            if (index === 0 && video.paused) align(video.currentTime, video);
          }}
          onTimeUpdate={event => {
            const video = event.currentTarget;
            if (index === 0 && !video.paused) align(video.currentTime, video, 0.12);
          }}
          onEnded={pause} />
        <figcaption>{name}</figcaption>
      </figure>)}
    </div>
    <div className="actions">
      <button type="button" className="button" onClick={play}>{tracks.length > 1 ? "同步播放" : "播放"}</button>
      <button type="button" className="button secondary" onClick={pause}>暂停</button>
      <button type="button" className="button secondary" onClick={() => step(-1)}>上一帧</button>
      <button type="button" className="button secondary" onClick={() => step(1)}>下一帧</button>
      <select aria-label="逐帧帧率" value={fps} style={{width:"auto"}} onChange={e => setFps(Number(e.target.value))}>
        {[24,25,30,50,60].map(rate => <option key={rate} value={rate}>{rate} fps</option>)}
      </select>
      <output>{time.toFixed(3)} 秒</output>
    </div>
    {tracks.length > 1 && <small>以第一段视频为准。暂停后拖动第一段进度条可同步定位，逐帧前请选好片源帧率。</small>}
    {error && <p className="notice warning" role="alert">{error}</p>}
  </div>;
}

export function ReviewVideos({ original, comparison, archive }: { original?: string; comparison?: string; archive?: string }) {
  const [clips, setClips] = useState<Clip[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => {
    controller.current?.abort();
    for (const clip of clips) URL.revokeObjectURL(clip.url);
  }, [clips]);

  async function open(path: string) {
    const abort = new AbortController();
    controller.current = abort;
    setLoading(true);
    setError("");
    try {
      const { archiveVideos } = await import("./archive-videos");
      const files = await archiveVideos(path, abort.signal);
      if (!files.length) {
        setError("未找到可预览的视频，请检查 ZIP 内容或下载原包。");
        return;
      }
      const ordered = files.sort((a,b) => rank(a.name) - rank(b.name));
      setClips(ordered);
      setSelected(ordered.filter(file => !original || rank(file.name) !== 0).slice(0, original ? 2 : 3).map(file => file.url));
    } catch {
      if (!abort.signal.aborted) setError("无法预览。请下载原包检查文件是否加密、损坏或超出预览上限。");
    } finally {
      if (!abort.signal.aborted) setLoading(false);
    }
  }

  if (!original && !comparison && !archive) return null;
  const tracks = [
    ...(original ? [{name:"任务原片",url:original}] : []),
    ...(comparison && comparison !== original ? [{name:"提交视频",url:comparison}] : []),
    ...clips.filter(file => selected.includes(file.url)),
  ];
  return <div className="adm-stack">
    {archive && !clips.length && <div>
      <button className="button secondary" type="button" disabled={loading} onClick={() => open(archive)}>
        {loading ? "正在读取视频…" : "预览 ZIP 内视频"}
      </button>
      <p className="meta" role="status">在本机浏览器解压，最多 12 段视频合计 200 MB。支持 MP4、WebM、OGV 及浏览器可播放的 MOV、M4V。</p>
    </div>}
    {error && <p className="notice warning" role="alert">{error}</p>}
    {!!clips.length && <fieldset className="adm-clip-list"><legend>选择要对照的视频（最多 3 段包内视频）</legend>
      {clips.map(({name,url}) => <label key={url}>
        <input type="checkbox" checked={selected.includes(url)} disabled={selected.length >= 3 && !selected.includes(url)}
          onChange={event => setSelected(event.target.checked ? [...selected,url] : selected.filter(item => item !== url))} />
        {name}
      </label>)}
    </fieldset>}
    {!!tracks.length && <Timeline key={tracks.map(track => track.url).join("|")} tracks={tracks} />}
  </div>;
}

function rank(name: string) {
  const file = name.split("/").pop() ?? "";
  return /对比|compare|comparison/i.test(file) ? 2 : /白模|white/i.test(file) ? 1 : /原片|原视频|original/i.test(file) ? 0 : 3;
}
