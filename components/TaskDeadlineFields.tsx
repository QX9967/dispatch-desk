"use client";

import { AntdRegistry } from "@ant-design/nextjs-registry";
import { ConfigProvider, DatePicker } from "antd";
import zhCN from "antd/locale/zh_CN";
import dayjs from "dayjs";
import "dayjs/locale/zh-cn";
import utc from "dayjs/plugin/utc";
import "./TaskDeadlineFields.css";

dayjs.extend(utc);

const format = "YYYY-MM-DD HH:mm";

export function DateTimeField({ name, label, initial, required, disabled, allowClear = false }: {
  name: string; label: string; initial: string; required?: boolean; disabled?: boolean; allowClear?: boolean;
}) {
  return <div className="task-deadline">
    <label htmlFor={name}>{label}</label>
    <DatePicker
      id={name}
      name={name}
      defaultValue={initial ? dayjs.utc(initial.replace(" ", "T")) : null}
      format={format}
      placeholder="选择日期与时间"
      showTime={{ showSecond: false }}
      showNow={false}
      needConfirm
      inputReadOnly
      required={required}
      disabled={disabled}
      allowClear={allowClear}
      classNames={{ popup: { root: "task-deadline-popup" } }}
    />
  </div>;
}

export function TaskScheduleFields({ claimUntil, claimHours, deliveryHours, capacity }: {
  claimUntil?: string; claimHours: number; deliveryHours: number; capacity: number;
}) {
  return <>
    <div className="form-grid task-schedule">
      <label>领取名额<input name="capacity" type="number" min={1} max={10000} defaultValue={capacity} required /></label>
      {claimUntil ? <AntdRegistry>
        <ConfigProvider locale={zhCN} theme={{ token: { colorPrimary: "#174039" } }}>
          <DateTimeField name="claim_until" label="领取截止（北京时间）" initial={claimUntil} required />
        </ConfigProvider>
      </AntdRegistry> : <label>领取时限（发布后，小时）<input name="claim_hours" type="number" min={1} max={720} defaultValue={claimHours} required /></label>}
      <label>交付时限（领取后，小时）<input name="delivery_hours" type="number" min={1} max={720} defaultValue={deliveryHours} required /></label>
    </div>
    <p className="form-note">领取截止时仍无人领取，将邮件通知运营。审核期间暂停交付计时。</p>
  </>;
}
