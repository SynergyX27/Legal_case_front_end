type ClockRecord = {
  ended_at?: string | null;
  attendance_server_now?: string;
  attendance_clock_offset?: number;
  future_finish?: boolean;
};

export function attachAttendanceClock<T extends ClockRecord>(record:T, receivedAt=Date.now()):T {
  const server=Date.parse(record.attendance_server_now || "");
  return {...record,attendance_clock_offset:Number.isFinite(server)?server-receivedAt:undefined};
}

export function futureAttendanceMs(record:ClockRecord, now:number):number {
  if(!record.ended_at)return 0;
  const offset=record.attendance_clock_offset;
  if(offset===undefined)return record.future_finish?Math.max(1000,Date.parse(record.ended_at)-now):0;
  return Math.max(0,Date.parse(record.ended_at)-(now+offset))||0;
}

export function FutureAttendanceNotice({record,now}:{record:ClockRecord;now:number}) {
  const ms=futureAttendanceMs(record,now);
  if(!ms)return null;
  const seconds=Math.ceil(ms/1000);
  const hours=Math.floor(seconds/3600), minutes=Math.floor(seconds%3600/60), remainder=seconds%60;
  const timer=[hours,minutes,remainder].map(n=>String(n).padStart(2,"0")).join(":");
  return <div className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
    <div className="font-semibold tabular-nums">Approval available in {timer}</div>
    <div>Finish · {new Date(record.ended_at!).toLocaleString()} (local)</div>
    <div>New York · {new Date(record.ended_at!).toLocaleString("en-US",{timeZone:"America/New_York"})}</div>
  </div>;
}
