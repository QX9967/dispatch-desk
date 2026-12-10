import Link from "next/link";
import { pointRate, levels, type workerLevel } from "@/lib/workbench";
import { Facts } from "./Primitives";

export type Progress = Awaited<ReturnType<typeof workerLevel>>;

export function LevelCard({ progress, full = false }: { progress?: Progress; full?: boolean }) {
  if (!progress) return <section className="wb-panel wb-level">
    <h2>我的等级</h2><p>登录后查看净经验、积分单价和在手额度。</p>
    <Link className="button secondary" href="/login">登录查看</Link>
  </section>;
  const { level, next, experience, completed, held } = progress;
  return <section className="wb-panel wb-level">
    <div className="row-head"><h2>我的等级</h2><span className="wb-level-tag">等级 {level.title}</span></div>
    <Facts rows={[["净经验", experience], ["当前单价", pointRate(level.rate)], ["在手时长", `${held} / ${level.cap} 秒`]]} />
    <progress aria-label="本等级升级进度" max={next ? next.min - level.min : 1}
      value={next ? Math.max(0, experience - level.min) : 1} />
    <p className="meta">累计验收 {completed} 秒 · {next ? `距下一级还差 ${next.min - experience} 经验` : "已达到最高等级"}</p>
    {full ? <div className="wb-table-wrap"><table className="wb-table">
      <thead><tr><th scope="col">等级</th><th scope="col">最低净经验</th><th scope="col">在手上限</th><th scope="col">积分单价</th></tr></thead>
      <tbody>{levels.map(row => <tr key={row.title} className={row === level ? "wb-current-level" : undefined}>
        <th scope="row">{row.title}{row === level ? " · 当前" : ""}</th><td>{row.min}</td><td>{row.cap} 秒</td><td>{pointRate(row.rate)}</td>
      </tr>)}</tbody>
    </table><p className="meta">每验收通过 1 秒增加 1 经验。首次交付超时按视频时长扣除经验，领取时锁定本单积分单价。</p></div>
      : <Link className="wb-text-link" href="/?view=levels">查看六级经验与积分规则</Link>}
  </section>;
}
