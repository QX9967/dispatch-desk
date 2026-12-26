import type { Drawing } from "./review-sheet";

export const topics = ["人物","动作","镜头","场景","道具","渲染","交付"];
export type Example = {
  video: string;
  drawing?: Drawing;
  fps: number;
  approx?: boolean;
  revision?: string;
  stage: string;
  hint?: string;
  time: number | null;
  shots: { number: number; file: string; time: number | null }[];
};

export type Lesson = {
  n: number;
  title: string;
  topic: string;
  tags?: string[];
  short: string;
  terms?: string;
  jobs: number;
  answer: string;
  steps: string[];
  check: string[];
  manual: number;
  cover: string | null;
  focus?: string;
  cases: Example[];
};

export const lessonVideoUrl = (file: string) => "/lesson-media/" + file.replace(/\.mp4$/, "");
export const lessonCode = (n: number) => "Q" + String(n).padStart(3, "0");

export function matchesLesson(item: Lesson, query: string) {
  const text = [lessonCode(item.n), item.title, item.topic, ...(item.tags ?? []), item.short, item.terms, item.answer,
    ...item.steps, ...item.check, item.focus, ...item.cases.map(c => c.hint)].join(" ").toLowerCase();
  return query.toLowerCase().trim().split(/\s+/).every(term => text.includes(term));
}

export function lessonFiles(lessons: Lesson[]) {
  const files = new Set<string>();
  for (const item of lessons) {
    if (item.cover) files.add(item.cover);
    for (const example of item.cases) {
      files.add(example.video);
      if (example.revision) files.add(example.revision);
      for (const shot of example.shots) files.add(shot.file);
    }
  }
  return files;
}

// A favorite and each checklist item are independent so concurrent updates can't overwrite each other.
export type Mark = { question: number; mark: number };
export const favorite = -1;

export function validMark(lessons: Lesson[], { question, mark }: Mark) {
  const lesson = lessons.find(item => item.n === question);
  return !!lesson && Number.isInteger(mark) && mark >= favorite && mark < lesson.check.length;
}

export function tagName(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ");
}
