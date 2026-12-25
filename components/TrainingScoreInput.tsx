"use client";

import { ReviewContext } from "./admin/ReviewContext";
import { useContext, useState } from "react";
import { trainingPassMark, trainingScoreFields } from "@/lib/training-scores";

export function TrainingScoreInput() {
  const studio=useContext(ReviewContext);
  const [scores, setScores] = useState(() => trainingScoreFields.map(f => Number(studio?.sheet.scores[f.name]||0)));
  return <>
    <div className="partner-score-fields">
      {trainingScoreFields.map(({ name, label, max }, index) => <label key={name}>{label}（满分 {max}）
        <input name={name} type="number" defaultValue={studio?.sheet.scores[name]} min={0} max={max} step={1} onChange={event => {
          studio?.update({scores:{...studio.sheet.scores,[name]:event.currentTarget.value}});
          const score = event.currentTarget.valueAsNumber;
          setScores(previous => previous.map((value, position) => position === index ? (Number.isFinite(score) ? score : 0) : value));
        }} />
      </label>)}
    </div>
    <p className="meta" aria-live="polite">合计 {scores.reduce((total, score) => total + score, 0)} / 100 · 通过线 {trainingPassMark} 分</p>
  </>;
}
