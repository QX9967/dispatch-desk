import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { dataDir } from "./db";
import { InputError } from "./input";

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
const extensions = /\.(png|jpe?g|webp|pdf|zip)$/i;

export function attachment(data: FormData) {
  const file = data.get("file");
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > 5 * 1024 * 1024) throw new InputError("附件不能超过 5 MB");
  if (!extensions.test(file.name) || file.name.length > 120) throw new InputError("请上传 PNG、JPG、WebP、PDF 或 ZIP");
  return file;
}

export async function saveAttachment(file: File) {
  const key = randomUUID();
  const contents = Buffer.from(await file.arrayBuffer());
  if (client) {
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: contents, ContentType: "application/octet-stream" }));
  } else {
    if (!localEnabled) throw new InputError("服务尚未配置附件存储，请提交成果链接");
    await mkdir(folder, { recursive: true, mode: 0o700 });
    await writeFile(join(folder, key), contents, { flag: "wx", mode: 0o600 });
  }
  return key;
}

export async function loadAttachment(key: string) {
  if (client) {
    const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!result.Body) throw new Error("Empty object");
    return result.Body.transformToByteArray();
  }
  if (!localEnabled) throw new Error("Local attachment storage is disabled");
  return new Uint8Array(await readFile(join(folder, key)));
}
