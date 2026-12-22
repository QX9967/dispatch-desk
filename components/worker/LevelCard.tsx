import Link from "next/link";
import { pointRate, levels, type workerLevel } from "@/lib/workbench";
import { Facts } from "./Primitives";

export type Progress = Awaited<ReturnType<typeof workerLevel>>;

export function LevelCard({ progress, full = false }: { progress?: Progress; full?: boolean }) {
  if (!progress) return <section className="wb-panel wb-level">
    <h2>接单等级</h2><p>通过新人试做后即可接单。等级由净经验决定，影响能同时领取的视频总时长和每秒积分。</p>
    <Link className="button secondary" href="/login">登录查看</Link>
  </section>;
  const { level, next, experience, completed, adjustment, held } = progress;
  return <section className="wb-panel wb-level">
    <div className="row-head"><h2>接单等级</h2><span className="wb-level-tag">{level.title}</span></div>
    <Facts rows={[["净经验", experience], ["每秒积分", pointRate(level.rate)], ["在手时长 / 上限", `${held} / ${level.cap} 秒`]]} />
    <progress aria-label="本等级升级进度" max={next ? next.min - level.min : 1}
      value={next ? Math.max(0, experience - level.min) : 1} />
    <p className="meta">累计验收 {completed} 秒{adjustment !== 0 && ` · 经验调整 ${adjustment > 0 ? "+" : ""}${adjustment}`} · {next ? `距下一级还差 ${next.min - experience} 经验` : "已达到最高等级"}</p>
    {full ? <>
      <div className="wb-table-wrap"><table className="wb-table">
      <thead><tr><th scope="col" className="list-index">序号</th><th scope="col">等级</th><th scope="col">净经验区间</th><th scope="col">在手时长上限</th><th scope="col">每秒积分</th></tr></thead>
      <tbody>{levels.map((row, index) => <tr key={row.title} className={row === level ? "wb-current-level" : undefined}>
        <td className="list-index">{index + 1}</td><th scope="row">{row.title}{row === level ? " · 当前" : ""}</th><td>{levelRange(row.min)}</td><td>{row.cap} 秒</td><td>{pointRate(row.rate)}</td>
      </tr>)}</tbody>
      </table></div>
      <ul>
        <li><strong>净经验</strong>等于验收通过的原视频总秒数，减去首次交付超时的原视频总秒数，再加上平台调整值。每秒对应 1 经验，净经验减少后会重新定级。</li>
        <li><strong>在手额度</strong>按未完结任务的原视频时长合计。1 级最多同时占用 20 秒，验收通过或任务回收后释放对应额度。</li>
        <li><strong>任务积分</strong>按领取时的等级单价锁定，在验收通过后计入本单积分。之后升降级按新等级计算下一单。</li>
        <li><strong>打回扣分</strong>同一任务前 2 次打回只警告，第 3 次扣除本单积分的 10%，后续不再扣分。</li>
        <li><strong>首单例外</strong>首单第 3 次打回时若待兑换积分为零，本单免扣，账户冻结 24 小时。期间不能接新单或兑换，仍可登录、修改交付和联系客服。到期自动解冻。</li>
        <li><strong>暂停接单</strong>按领取顺序，连续 3 个任务各被打回至少 3 次，暂停接单 48 小时。已领取的任务仍可提交。</li>
        <li><strong>首次交付超时</strong>会回收任务并按原视频时长扣除经验。任务回收、释放额度和扣除经验同时生效。</li>
      </ul>
    </> : <Link className="wb-text-link" href="/?view=levels">查看等级、经验和在手额度规则</Link>}
  </section>;
}

function levelRange(min: number) {
  const next = levels.find(level => level.min > min);
  if (!min) return `低于 ${next?.min}`;
  return next ? `${min}–${next.min - 1}` : `${min} 及以上`;
}
