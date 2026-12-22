import { assetReview } from "@/lib/asset-review";
import { db } from "@/lib/db";
import { dateTime } from "@/lib/records";
import { ScreenshotGallery } from "../ReviewScreenshots";
import "./asset-review.css";

const roundNames = ["接单", "初审", "二审", "三审"];

function Moment({ round, at }: { round: number; at?: Date }) {
  return <div className="asset-review-moment">
    <strong>{roundNames[round] ?? `第 ${round} 次审核`}</strong>
    {at && <time dateTime={at.toISOString()}>{dateTime(at)}</time>}
  </div>;
}

// Only used on the authenticated administrator task and order detail pages.
export async function AssetReviewHistory({ url }: { url?: string | null }) {
  const history = url ? await assetReview(await db(), url) : undefined;
  if (!history) return null;
  // The 2022 reference document predates the platform's delivery timeline.
  const referenceOnly = dateTime(history.claimedAt).startsWith("2022-");
  return <section className="surface body-section asset-review" id="asset-review" aria-labelledby="asset-review-title">
    <div className="asset-review-heading">
      <h2 id="asset-review-title">历史抽审</h2>
      <span className="meta">{history.rounds.length} 轮审核 · {history.count} 处差异</span>
    </div>
    <p className="meta">《白模对比抽审记录》第 {history.sourceNumber} 条 · {history.work} · {referenceOnly ? "外部抽审参考" : "原记录时间（北京时间）"}</p>
    <p>上图为原片，下图为白模。点击截图可放大，对照脸贴、胸贴和肢体姿势查看主角的神态与动作。</p>
    <ol className="asset-review-timeline">
      {!referenceOnly && <li><Moment round={0} at={history.claimedAt} /></li>}
      {history.rounds.map(round => <li key={round.round}>
        <Moment round={round.round} at={referenceOnly ? undefined : round.reviewedAt} />
        {round.findings.map(finding => <div className="asset-finding" key={finding.id}>
          <ScreenshotGallery urls={["/api/asset-reviews/" + finding.id]} label={finding.subject} />
          <div>
            <h3>{String(finding.position).padStart(2, "0")}　{finding.subject}</h3>
            <p className="verbatim">{finding.detail}</p>
          </div>
        </div>)}
      </li>)}
    </ol>
  </section>;
}
