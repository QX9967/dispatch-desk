import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { dataDir, db, first } from "@/lib/db";
import { currentAccount } from "@/lib/auth";
import { uuid } from "@/lib/input";
import { requestedRange } from "@/lib/media-range";
import catalog from "@/lib/mistakes.json";
import { historyPath, type TeachingCase } from "@/lib/lesson-catalog";
import { attachmentBytes, loadAttachment } from "@/lib/storage";

// A file can be shared by several questions. Only a visible use grants public access.
const sources=new Map<string,{n:number;video:string}[]>();
for(const topic of catalog) {
  topic.cases.forEach((example,index)=>{
    const files=[example.video,...example.shots.map(s=>s.file)];
    if(index===0&&topic.cover) files.push(topic.cover);
    if("revision" in example && example.revision) files.push(example.revision);
    for(const file of files) sources.set(file,[...sources.get(file)??[],{n:topic.n,video:example.video}]);
  });
}
async function available(file:string) {
  const uses=sources.get(file);
  if(!uses) return false;
  return !!await first(await db(),`SELECT 1 FROM unnest($1::int[], $2::text[]) AS s(n,video)
    LEFT JOIN lesson_topics t ON s.n=t.n LEFT JOIN lesson_hidden h ON s.n=h.n AND s.video=h.video
    WHERE coalesce(t.visible,true) AND h.video IS NULL LIMIT 1`,[uses.map(s=>s.n),uses.map(s=>s.video)]);
}

async function locate(name:string) {
  const match=/^([0-9a-f-]{36})-(v|i\d+)$/.exec(name);
  if (match && uuid(match[1])) {
    const row=await first<TeachingCase & {accessible:boolean}>(await db(),`SELECT c.*,c.published AND coalesce(t.visible,c.n=ANY($2::int[])) AS accessible
      FROM lesson_cases c LEFT JOIN lesson_topics t USING(n) WHERE c.id=$1`,[match[1],catalog.map(s=>s.n)]);
    if (!row || (!row.accessible && (await currentAccount())?.role!=="admin")) return;
    const video=match[2]==="v";
    const key=video?row.video_key:row.images[Number(match[2].slice(1))];
    if (!key) return;
    return {key,size:await attachmentBytes(key),type:video?"video/mp4":"image/webp"};
  }
  // Extensionless video URLs preserve byte ranges behind the CDN.
  const file=/^[a-f0-9]{24}$/.test(name)?name+".mp4":name;
  let path:string;
  if (file.startsWith("archive-")) {
    const ref=file.slice(8).replace("-","/");
    if (!/^(private|lessons)\/[a-f0-9]{24}\.(jpg|jpeg|png|webp|mp4)$/.test(ref) || (await currentAccount())?.role!=="admin") return;
    path=historyPath(ref);
  } else {
    if (!/^[a-f0-9]{24}\.(mp4|jpg|webp)$/.test(file) || !await available(file)) return;
    path=join(dataDir,"lessons",file);
  }
  const {size}=await stat(/* turbopackIgnore: true */ path);
  const type=file.endsWith(".mp4")?"video/mp4":file.endsWith(".webp")?"image/webp":file.endsWith(".png")?"image/png":"image/jpeg";
  return {path,size,type};
}
export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const asset=await locate((await params).file).catch(error=>{
    if (error.code!=="ENOENT"&&error.name!=="NotFound") throw error;
  });
  if (!asset || asset.size===undefined) return new Response(null,{status:404});
  const {size,type}=asset;
  const header = request.headers.get("range");
  const range = header ? requestedRange(header, size) : undefined;
  if (header && !range) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  const headers = new Headers({
    "Content-Type": type,
    "Content-Length": String(range ? range.end - range.start + 1 : size),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store, no-transform",
    "X-Content-Type-Options": "nosniff",
  });
  if (range) headers.set("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
  const stream = asset.key ? await loadAttachment(asset.key,range) :
    Readable.toWeb(createReadStream(asset.path!,range)) as ReadableStream<Uint8Array>;
  return new Response(stream, { status: range ? 206 : 200, headers });
}
