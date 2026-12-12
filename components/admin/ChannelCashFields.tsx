"use client";

import { useState } from "react";

export function ChannelCashFields({ initial, rate, wechat }: { initial: boolean; rate: string; wechat: string }) {
  const [cash, setCash] = useState(initial);
  return <>
    <label>渠道结算方式<select name="cash_enabled" value={cash ? "yes" : "no"} onChange={event => setCash(event.target.value === "yes")}>
      <option value="no">纯积分提成</option>
      <option value="yes">积分提成及按人头现金结算</option>
    </select></label>
    <div className={cash ? "form-grid" : undefined} hidden={!cash}>
      <label>平台结算单价（元/人）<input name="rate" inputMode="decimal" defaultValue={rate} disabled={!cash} required={cash} /></label>
      <label>链主收款微信<input name="wechat" maxLength={100} defaultValue={wechat} disabled={!cash} required={cash} /></label>
    </div>
    <p className="form-note">{cash ? "现金单价在新人注册时锁定。调整只影响之后注册的成员。"
      : "按成员通过验收的时长和渠道阶梯计入积分。已有现金费用继续按注册时的规则结算。"}</p>
  </>;
}
