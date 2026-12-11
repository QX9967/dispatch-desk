"use client";

import { AntdRegistry } from "@ant-design/nextjs-registry";
import { ConfigProvider, DatePicker } from "antd";
import zhCN from "antd/locale/zh_CN";
import dayjs from "dayjs";
import "dayjs/locale/zh-cn";
import utc from "dayjs/plugin/utc";
import { useState } from "react";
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

export function TaskScheduleFields({ claimUntil, dueAt, initialDuration, initialCapacity, newcomerLimit }: {
  claimUntil: string; dueAt: string; initialDuration: string; initialCapacity: number; newcomerLimit: number;
}) {
  const [duration, setDuration] = useState(initialDuration);
  const [capacity, setCapacity] = useState(String(initialCapacity));
  const timed = duration !== "";
  return <>
    <div className="form-grid">
      <label>原视频时长（秒）<input name="duration_seconds" type="number" min={1} max={1000} value={duration}
        onChange={event => setDuration(event.target.value)} aria-describedby="task-duration-help" /></label>
      <label>领取名额<input name="capacity" type="number" min={1} max={10000} value={timed ? "1" : capacity}
        onChange={event => setCapacity(event.target.value)} disabled={timed} required /></label>
    </div>
    <p className="form-note" id="task-duration-help">填写时长后自动设为单人领取，首次交付按领取后 24 小时计算。面向新人的任务时长应在 {newcomerLimit} 秒以内。</p>
    <AntdRegistry>
      <ConfigProvider locale={zhCN} theme={{ token: { colorPrimary: "#285d67" } }}>
        <div className="form-grid">
          <DateTimeField name="claim_until" label="领取截止（北京时间）" initial={claimUntil} required />
          <div hidden={timed}>
            <DateTimeField name="due_at" label="固定交付截止（北京时间）" initial={dueAt} required={!timed} disabled={timed} />
          </div>
          {timed && <label>交付截止<input readOnly value="领取后 24 小时" /></label>}
        </div>
      </ConfigProvider>
    </AntdRegistry>
  </>;
}
