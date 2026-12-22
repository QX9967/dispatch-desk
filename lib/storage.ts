import { S3Client, GetObjectCommand, HeadObjectCommand, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { File } from "node:buffer";
import { mkdir, open, rm, stat } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { attachmentLimitBytes, attachmentSizeError } from "./attachment-limits";
import { dataDir } from "./db";
import { InputError } from "./input";
import { encodePreview, fileSize, previewKey } from "./task-preview";

const bucket = process.env.S3_BUCKET;
const client = bucket ? new S3Client({
  region: process.env.S3_REGION || "us-east-1",
  endpoint: process.env.S3_ENDPOINT,
  forcePathStyle: Boolean(process.env.S3_ENDPOINT),
}) : undefined;
const folder = join(dataDir, "files");
const localEnabled = process.env.NODE_ENV !== "production"
  || process.env.APP_LOCAL_MODE === "1"
  || process.env.APP_LOCAL_ATTACHMENTS === "1";

export function attachment(data: FormData, field = "file") {
  const file = data.get(field);
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > attachmentLimitBytes) throw new InputError(attachmentSizeError);
  if (file.name.length > 255) throw new InputError("附件名称不能超过 255 个字符");
  return file;
}

export async function saveAttachment(file: File) {
  const key = randomUUID();
  if (client) {
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: Buffer.from(await file.arrayBuffer()), ContentType: "application/octet-stream" }));
  } else {
    if (!localEnabled) throw new InputError("服务尚未配置附件存储，请联系运营");
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const path = join(folder, key);
    const output = await open(path, "wx", 0o600);
    try {
      await pipeline(file.stream(), output.createWriteStream());
    } catch (error) {
      await output.close();
      await rm(path, { force: true });
      throw error;
    }
  }
  return key;
}

export async function attachmentBytes(key: string) {
  if (client) {
    const result = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return result.ContentLength;
  }
  if (!localEnabled) throw new Error("Local attachment storage is disabled");
  return (await stat(join(folder, key))).size;
}

export async function loadAttachment(key: string, range?: { start: number; end: number }): Promise<ReadableStream<Uint8Array>> {
  if (client) {
    const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key, Range: range ? `bytes=${range.start}-${range.end}` : undefined }));
    if (!result.Body) throw new Error("Empty object");
    return result.Body.transformToWebStream();
  }
  if (!localEnabled) throw new Error("Local attachment storage is disabled");
  const file = await open(join(folder, key), "r");
  return Readable.toWeb(file.createReadStream(range)) as unknown as ReadableStream<Uint8Array>;
}

export async function localPreview(key: string) {
  if (client || !localEnabled) return;
  const name = previewKey(key);
  const size = await fileSize(join(folder, name));
  if (size) return { key: name, size };
}

export async function createTaskPreview(key: string) {
  const ffmpeg = process.env.TASK_PREVIEW_FFMPEG;
  if (!client && localEnabled && ffmpeg) await encodePreview(ffmpeg, join(folder, key));
}

export async function discardAttachment(key: string) {
  if (client) {
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  } else if (localEnabled) {
    await rm(join(folder, key), { force: true });
    await rm(join(folder, previewKey(key)), { force: true });
  }
}
