"use client";

import { AntdRegistry } from "@ant-design/nextjs-registry";
import { ConfigProvider, Select } from "antd";
import zhCN from "antd/locale/zh_CN";
import { useId, useState, type ReactNode } from "react";
import { DateTimeField } from "@/components/TaskDeadlineFields";

export function FilterTheme({ children }: { children: ReactNode }) {
  return <AntdRegistry>
    <ConfigProvider locale={zhCN} theme={{ token: { colorPrimary: "#174039", borderRadius: 8, controlHeight: 38 } }}>
      {children}
    </ConfigProvider>
  </AntdRegistry>;
}

export function FilterSelect({ name, label, initial, options }: {
  name: string; label: string; initial: string; options: Record<string, string>;
}) {
  const id = useId();
  const [value, setValue] = useState(initial);
  const choices = Object.entries(options).map(([value, label]) => ({ value, label }));
  const all = choices.findIndex(choice => choice.value === "");
  if (all > 0) choices.unshift(...choices.splice(all, 1));
  return <div className="partner-filter-field">
    <label id={id}>{label}</label>
    <Select aria-labelledby={id} value={value} onChange={setValue} virtual={false}
      options={choices} />
    <input type="hidden" name={name} value={value} />
  </div>;
}

export function FilterDates({ from, to }: { from: string; to: string }) {
  return <>
    <DateTimeField name="from" label="起始时间（北京时间）" initial={from} allowClear />
    <DateTimeField name="to" label="结束时间（北京时间）" initial={to} allowClear />
  </>;
}
