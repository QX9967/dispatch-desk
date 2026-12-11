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

export function DateTimeField({ name, label, initial, required, allowClear = false }: {
  name: string; label: string; initial: string; required?: boolean; allowClear?: boolean;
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
      allowClear={allowClear}
      classNames={{ popup: { root: "task-deadline-popup" } }}
    />
  </div>;
}

export function TaskDeadlineFields({ claimUntil, dueAt }: { claimUntil: string; dueAt: string }) {
  return <AntdRegistry>
    <ConfigProvider locale={zhCN} theme={{ token: { colorPrimary: "#285d67" } }}>
      <div className="form-grid">
        <DateTimeField name="claim_until" label="领取截止（北京时间）" initial={claimUntil} required />
        <DateTimeField name="due_at" label="固定交付截止（北京时间）" initial={dueAt} />
      </div>
    </ConfigProvider>
  </AntdRegistry>;
}
