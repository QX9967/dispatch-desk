import test from "node:test";
import assert from "node:assert/strict";
import catalog from "../lib/mistakes.json" with { type: "json" };
import { favorite, lessonCode, lessonFiles, lessonVideoUrl, matchesLesson, validMark } from "../lib/mistakes.ts";

test("public lessons keep original numbers, sort order and curated media only", () => {
  assert.equal(new Set(catalog.map(item => item.n)).size, 50);
  assert.equal(new Set(catalog.map(item => item.topic)).size, 7);
  assert.equal(catalog.flatMap(item => item.cases).length, 174);
  for (const [index, item] of catalog.entries()) {
    assert(item.jobs <= (catalog[index - 1]?.jobs ?? Infinity));
    assert(item.check.length && item.steps.length);
    for (const c of item.cases) {
      assert(c.hint || item.focus);
      assert(c.fps > 0);
      assert(c.time == null || c.time >= 0);
      for (const key of Object.keys(c)) {
        assert(["video", "stage", "time", "approx", "shots", "hint", "revision", "fps"].includes(key));
      }
      for (const shot of c.shots) {
        assert.deepEqual(Object.keys(shot).sort(), ["file", "number", "time"]);
        assert(shot.number > 0 && (shot.time === null || shot.time >= 0));
      }
    }
  }
  const files = lessonFiles(catalog);
  for (const file of files) assert.match(file, /^[a-f0-9]{24}\.(jpg|webp|mp4)$/);
  for (const file of files) {
    if (file.endsWith(".mp4")) assert.match(lessonVideoUrl(file), /^\/lesson-media\/[a-f0-9]{24}$/);
  }
  assert.equal(files.has("../schema.sql"), false);
});

test("search by code, multiple keywords and aliases", () => {
  const find = term => catalog.filter(item => matchesLesson(item, term)).map(item => item.n);
  assert.equal(lessonCode(6), "Q006");
  assert.deepEqual(find(" q034 手臂 "), [34]);
  assert.deepEqual(find("借位 穿模"), [77]);
  assert.deepEqual(find("上下反了"), [61]);
  assert.deepEqual(find("Q098 穿模"), []);
});

test("marks are restricted to a known question and a favorite or existing check", () => {
  const valid = (question, mark) => validMark(catalog, { question, mark });
  assert(valid(34, favorite));
  assert(valid(34, 1));
  for (const mark of [-2, 0.5, 2, null, "0"]) assert(!valid(34, mark));
  assert(!valid(1, favorite));
  assert(!valid("34", 0));
});
