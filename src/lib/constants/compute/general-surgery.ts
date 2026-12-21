import { ComputeFn } from "./types";
import { unwrap } from "./shared";

// Current time in IST, formatted as "DD-MM-YYYY, HH:MM:SS AM/PM IST".
const nowIST = (): string => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).formatToParts(new Date());
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return `${p.day}-${p.month}-${p.year}, ${p.hour}:${p.minute}:${p.second} ${p.dayPeriod} IST`;
};

// Stamp the current IST time once when the checkbox is ticked; keep it stable on
// later renders; clear it when unticked. The `v.<time> ||` guard is what stops
// an infinite re-stamp loop.
const stampWhen =
  (checkboxKey: string, timeKey: string): ComputeFn =>
  (v) =>
    unwrap(v[checkboxKey]) ? (v[timeKey] as string) || nowIST() : '';

export const generalSurgeryCompute: Record<string, ComputeFn> = {
  netFluidBalance: (v) => {
    const inFluid = Number(unwrap(v.totalCrystalloidsColloids)) || 0;
    const ebl = Number(unwrap(v.estimatedBloodLoss)) || 0;
    const urine = Number(unwrap(v.urineOutput)) || 0;
    return {value:inFluid - ebl - urine,unit:'mL'};
  },
  whoSignInTime: stampWhen('whoSignIn', 'whoSignInTime'),
  whoTimeOutTime: stampWhen('whoTimeOut', 'whoTimeOutTime'),
  whoSignOutTime: stampWhen('whoSignOut', 'whoSignOutTime'),
};