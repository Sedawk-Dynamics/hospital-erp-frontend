'use client';

import { FrontDeskDashboard } from '@/components/hospital/role-dashboards';

// Item 028: the unified front desk — find the patient once, then book, give a
// token, bill and print from the same screen. The front desk role also lands on
// it as their Home (/hospital); this route opens it for the cashier and the
// hospital admin.
export default function FrontDeskPage() {
  return <FrontDeskDashboard />;
}
