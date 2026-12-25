"use client";

import { useEffect, useState } from "react";
import type { Clip } from "./archive-videos";

export type Version={id:string;file:string|null;url:string|null};

export function useClips(version?:Version,active=true) {
  const [result,setResult]=useState<{id:string;clips:Clip[];error?:string}>();
  const id=version?.id, file=version?.file??"", url=version?.url;
  const packed=/\.(zip|rar)$/i.test(file);
  useEffect(()=>{
    if (!active||!id||!packed)return;
    const controller=new AbortController();
    let clips:Clip[]=[];
    async function load(){
      try {
        const {archiveVideos}=await import("./archive-videos");
        clips=await archiveVideos("/files/"+id,controller.signal,/\.rar$/i.test(file));
        if (!clips.length) throw new Error();
        const rank=(clip:Clip)=>/对比|compare|comparison/i.test(clip.name)?0:/白模|white/i.test(clip.name)?1:2;
        if (controller.signal.aborted) clips.forEach(c=>URL.revokeObjectURL(c.url));
        else setResult({id:id!,clips:clips.sort((a,b)=>rank(a)-rank(b))});
      } catch {
        if (!controller.signal.aborted)setResult({id:id!,clips:[],error:"无法预览，请下载交付包核对。"});
      }
    }
    void load();
    return ()=>{
      controller.abort();
      clips.forEach(c=>URL.revokeObjectURL(c.url));
      setResult(undefined);
    };
  },[active,id,file,packed]);
  if (!id) return {clips:[] as Clip[]};
  if (packed) return result?.id===id?result:{clips:[] as Clip[]};
  const direct=url&&/\.(mp4|webm|ogv)(?:[?#]|$)/i.test(url)?url:/\.(mp4|webm|ogv)$/i.test(file)?"/files/"+id+"?preview=1":null;
  return direct?{clips:[{name:file||"提交视频",url:direct}] as Clip[]}:{clips:[] as Clip[],error:"请通过成果链接查看本轮材料。"};
}
