import { notFound, redirect } from "next/navigation";
import { accountHome, currentAccount } from "@/lib/auth";
import { channelBands } from "@/lib/channel-points";
import { queryValue, type QueryArgs } from "@/lib/partner-members";
import { channelLink, partnerChannel } from "@/lib/recruiting";
import { pageNumber } from "@/lib/pagination";
import { PartnerDesk } from "@/components/PartnerDesk";
import { PartnerShell, type PartnerSection } from "@/components/partner/PartnerShell";
import { PartnerInvitePreview, PartnerOverview } from "@/components/partner/PartnerOverview";
import { PartnerMemberDetail, PartnerMembers, PartnerTraining, PartnerTrainingRecord } from "@/components/partner/PartnerMembers";
import { PartnerPointDetail, PartnerPoints } from "@/components/partner/PartnerPoints";
import { BackLink } from "@/components/worker/Primitives";
import { TrainingView } from "@/components/worker/TrainingView";
import { PartnerAccount } from "@/components/partner/PartnerAccount";

export const metadata = { title: "渠道商工作台" };

export default async function Partner({ searchParams }: { searchParams: Promise<QueryArgs> }) {
  const [actor, args] = await Promise.all([currentAccount(), searchParams]);
  if (!actor) redirect("/login");
  if (actor.role !== "partner") redirect(accountHome(actor.role));
  const [channel, bands] = await Promise.all([partnerChannel(actor.id), channelBands()]);
  const view = queryValue(args.view) || (args.link || args.edit || args.done ? "recruiting" : "overview");
  const page = pageNumber(args.page);
  const member = queryValue(args.member);
  const order = queryValue(args.order);
  const period = args.period === "month" || args.period === "all" ? args.period : "week";
  let active: PartnerSection = "overview";
  let content;
  if (view === "account") {
    active = "account";
    content = <PartnerAccount account={actor} channel={channel?.name} saved={args.done === "saved"} />;
  } else if (!channel) {
    content = <p className="notice warning">此账号尚未开通渠道，请联系运营。</p>;
  } else {
    switch (view) {
      case "members":
        active = "members";
        content = member ? <PartnerMemberDetail owner={actor.id} id={member} page={page} saved={args.done === "saved"} />
          : <PartnerMembers owner={actor.id} args={args} page={page} />;
        break;
      case "training":
        active = "training";
        content = member ? <PartnerTrainingRecord page={page} owner={actor.id} id={member} /> : <PartnerTraining owner={actor.id} args={args} page={page} />;
        break;
      case "course":
        active = "training";
        content = <><BackLink href="/partner?view=training">返回培训进度</BackLink><TrainingView preview /></>;
        break;
      case "points":
        active = "points";
        content = order ? <PartnerPointDetail owner={actor.id} id={order} rawMilestone={args.milestone} /> : <PartnerPoints owner={actor.id} args={args} page={page} />;
        break;
      case "invite": {
        active = "recruiting";
        const link = args.link ? await channelLink(actor.id,queryValue(args.link)) : undefined;
        if (!link) notFound();
        content = <PartnerInvitePreview channel={channel.name} active={channel.active} link={link} />;
        break;
      }
      case "recruiting":
        active = "recruiting";
        content = <PartnerDesk linksPage={pageNumber(args.linksPage)} owner={actor.id} name={channel.name} active={channel.active} cash={channel.cash_enabled}
          linkId={queryValue(args.link)} edit={queryValue(args.edit)} page={page} done={queryValue(args.done)} />;
        break;
      default:
        content = <PartnerOverview page={page} owner={actor.id} name={channel.name} active={channel.active} bands={bands} period={period} />;
    }
  }
  return <PartnerShell account={actor} channel={channel?.name} active={active} bands={bands}>{content}</PartnerShell>;
}
