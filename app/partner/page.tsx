import { redirect } from "next/navigation";
import { accountHome, currentAccount } from "@/lib/auth";
import { partnerChannel } from "@/lib/recruiting";
import { referralPage } from "@/components/ReferralList";
import { PartnerDesk } from "@/components/PartnerDesk";
import { Shell } from "@/components/Shell";

export const metadata = { title: "渠道招募" };

export default async function Partner({ searchParams }: {
  searchParams: Promise<{ link?: string; edit?: string; page?: string; done?: string }>;
}) {
  const [actor, args] = await Promise.all([currentAccount(), searchParams]);
  if (!actor) redirect("/login");
  if (actor.role !== "partner") redirect(accountHome(actor.role));
  const channel = await partnerChannel(actor.id);
  return <Shell account={actor}>
    {channel ? <PartnerDesk owner={actor.id} name={channel.name} active={channel.active}
      linkId={args.link} edit={args.edit} page={referralPage(args.page)} done={args.done === "saved" || args.done === "created" ? args.done : undefined} />
      : <p className="notice warning">此账号尚未开通渠道，请联系运营。</p>}
  </Shell>;
}
