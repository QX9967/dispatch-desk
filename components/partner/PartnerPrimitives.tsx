import { Status } from "@/components/Records";
import { dateTime } from "@/lib/records";
import { trainingStates, type TrainingState } from "@/lib/partner-members";
import "./partner.css";

export const briefDate = (date: Date | null) => date ? dateTime(date) : "—";

export function TrainingStatus({ value }: { value: TrainingState }) {
  return <Status value={value} label={trainingStates[value]} />;
}

export { ListTable as PartnerTable } from "@/components/ListTable";

export function WindowError({ reversed }: { reversed: boolean }) {
  return reversed && <p className="notice warning" role="alert">结束时间应晚于或等于起始时间。</p>;
}
