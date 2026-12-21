import Image from "next/image";
import Link from "next/link";
import { ChevronRight, Clapperboard, Coins, LayoutGrid, Link2, UsersRound } from "lucide-react";
import type { ReactNode } from "react";
import { AvatarMenu } from "@/components/AvatarMenu";
import type { Account } from "@/lib/auth";
import { WorkspaceDialog } from "@/components/worker/WorkspaceDialog";
import { pointLabel, pointRate } from "@/lib/workbench";
import type { ChannelBand } from "@/lib/channel-points";
import "../worker/theme.css";
import "../worker/workspace.css";
import "./partner.css";

const navigation = [
  { id: "overview", title: "渠道概览", icon: LayoutGrid },
  { id: "members", title: "我的用户", icon: UsersRound },
  { id: "training", title: "新人培训", icon: Clapperboard },
  { id: "points", title: "积分明细", icon: Coins },
  { id: "recruiting", title: "招募链接", icon: Link2 },
] as const;

export type PartnerSection = typeof navigation[number]["id"] | "account";

function ChannelRules({ bands }: { bands: ChannelBand[] }) {
  return <WorkspaceDialog title="渠道等级与奖励" label="查看渠道等级规则" triggerClassName="partner-rules">
    <p>按团队正式任务的有效验收秒数分段计提，达标奖励在首次达到节点时入账。</p>
    <div className="wb-table-wrap" tabIndex={0} role="region" aria-label="渠道等级表">
      <table className="wb-table partner-rules-table">
        <thead><tr><th scope="col" className="list-index">序号</th><th scope="col">等级</th><th scope="col">累计秒段</th><th scope="col">积分单价</th><th scope="col">奖励</th></tr></thead>
        <tbody>{bands.map((band, index) => <tr key={band.level}>
          <td className="list-index">{index + 1}</td><th scope="row">{band.level} 级</th>
          <td>{band.end_seconds === null ? "超过 " + band.start_seconds : (band.start_seconds + 1) + "–" + band.end_seconds} 秒</td>
          <td>{pointRate(band.rate_tenths)}</td>
          <td>{band.reward_tenths ? pointLabel(band.reward_tenths) : "—"}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </WorkspaceDialog>;
}

export function PartnerShell({ account, channel, active, bands, children }: {
  account: Account; channel?: string; active: PartnerSection; bands: ChannelBand[]; children: ReactNode;
}) {
  return <div className="workbench partner-workbench">
    <a className="skip" href="#content">跳到正文</a>
    <aside className="wb-rail">
      <Link className="wb-wordmark" href="/partner">
        <Image src="/workbench/mark.png" width={44} height={42} alt="数渡" priority />渠道商工作台
      </Link>
      <nav className="wb-nav" aria-label="渠道商工作台">{navigation.map(({ id, title, icon: Icon }) =>
        <Link key={id} href={id === "overview" ? "/partner" : "/partner?view=" + id} aria-current={active === id ? "page" : undefined}>
          <Icon size={18} aria-hidden="true" /><span>{title}</span>
        </Link>)}</nav>
      <div className="wb-rail-end"><ChannelRules bands={bands} /></div>
    </aside>
    <div className="wb-stage">
      <header className="wb-top">
        <div className="wb-crumb"><Link href="/partner" aria-label="数渡渠道商工作台">
          <span>渠道商工作台</span><Image src="/workbench/mark.png" alt="" width={28} height={27} />
        </Link><ChevronRight size={14} aria-hidden="true" /><strong>{active === "account" ? "个人中心" : navigation.find(tab => tab.id === active)?.title}</strong></div>
        <AvatarMenu accountId={account.id} name={account.display_name ?? channel ?? account.username} profile="/partner?view=account" />
      </header>
      <main id="content" className="wb-content">{children}</main>
    </div>
  </div>;
}

export { ChannelRules };
