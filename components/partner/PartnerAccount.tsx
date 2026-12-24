import { ChangePassword } from "@/components/ChangePassword";
import { Facts, PageHeading } from "@/components/worker/Primitives";
import type { Account } from "@/lib/auth";

export function PartnerAccount({ account, channel }: { account: Account; channel?: string }) {
  return <>
    <PageHeading title="个人中心" />
    <div className="wb-columns">
      <section className="wb-panel">
        <h2>账号资料</h2>
        <Facts rows={[["登录账号", account.username], ["角色", "渠道商"], ["渠道名称", channel ?? "—"]]} />
      </section>
      <section className="wb-panel"><ChangePassword role="partner" /></section>
    </div>
  </>;
}
