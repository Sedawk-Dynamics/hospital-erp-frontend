'use client';

import { OtScheduleBoard } from '@/components/ot/ot-schedule-board';

/** The OT desk's scheduling screen, for doctors. Their own cases stay on OT List. */
export default function DoctorOtSchedulePage() {
  return <OtScheduleBoard title="OT Scheduling" canManageTheatres={false} forDoctor />;
}
