import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { encodePreview, fileSize, previewKey } from "../lib/task-preview.ts";
import { taskPreviewUrl } from "../lib/task-video.ts";
import { requestedRange } from "../lib/media-range.ts";

test("only request previews for internal task MP4 links", () => {
  const url = "/media/83041d4d-2c6c-42bb-b43c-989aa407cedb/file.mp4";
  assert.equal(taskPreviewUrl(url), url + "?preview=1");
  for (const original of [url + "?download=1", "blob:local", "https://example.org" + url, url.replace("mp4","zip")]) {
    assert.equal(taskPreviewUrl(original), original);
  }
});

test("preview byte ranges use the smaller representation's length", () => {
  assert.deepEqual(requestedRange("bytes=0-1", 1500), {start:0, end:1});
  assert.deepEqual(requestedRange("bytes=500-", 1500), {start:500, end:1499});
  assert.deepEqual(requestedRange("bytes=-200", 1500), {start:1300, end:1499});
  assert.equal(requestedRange("bytes=1500-", 1500), undefined);
});

test("encoder failures leave original content and existing previews intact", async t => {
  const dir = await mkdtemp(join(tmpdir(), "dispatch-preview-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const original = join(dir,"asset");
  await writeFile(original, "original");
  assert.equal(await fileSize(previewKey(original)),0);
  await writeFile(previewKey(original), "playable");
  await assert.rejects(encodePreview(join(dir,"missing-encoder"),original), {code:"ENOENT"});
  assert.equal(await readFile(original,"utf8"),"original");
  assert.equal(await readFile(previewKey(original),"utf8"),"playable");
  assert.equal((await readdir(dir)).length,2);
});
