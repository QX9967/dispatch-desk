import { savePartnerProfile } from "@/app/account-actions";
import { ActionForm } from "@/components/ActionForm";
import { ChangePassword } from "@/components/ChangePassword";
import { PageHeading } from "@/components/worker/Primitives";
import type { Account } from "@/lib/auth";

export function PartnerAccount({ account, channel, saved }: { account: Account; channel?: string; saved: boolean }) {
  return <>
    <PageHeading title="个人中心" />
    {saved && <p className="notice success" role="status">账号资料已保存。</p>}
    <div className="wb-columns">
      <section className="wb-panel">
        <h2>账号资料</h2>
        <p className="meta">角色　渠道商{channel && " · " + channel}</p>
        <ActionForm action={savePartnerProfile} className="work-form" key={account.display_name}>
          <label>登录账号<input value={account.username} readOnly /></label>
          <label>显示名称<input name="display_name" maxLength={60} defaultValue={account.display_name ?? channel ?? account.username} required /></label>
          <button className="button">保存资料</button>
        </ActionForm>
      </section>
      <section className="wb-panel"><ChangePassword role="partner" /></section>
    </div>
  </>;
}
