'use client';

import { Loader2, Printer, Receipt, Ticket } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatDate } from '@/lib/date-utils';
import { rupees } from '@/lib/follow-up-fee';
import { PANEL_WIDTH } from '@/components/shared/panel-shell';
import { useReceipts } from '@/hooks/use-hospital';
import {
  doctorLabel,
  shortTime,
  tokenOf,
  useDeskPatientBills,
  useDeskTodayAppointments,
  type DeskAppointment,
  type DeskPatient,
} from '@/hooks/use-front-desk';
import { ReceiptDownloadButton } from '@/components/hospital/billing/week12-dialogs';
import { BillRow, useBillPrinter } from './desk-bill-panel';

// Everything the desk hands over on paper: today's token slip, payment
// receipts and bills. Read-only — printing never changes a bill.

const RECENT = 10;

export function DeskPrintPanel({
  open,
  onOpenChange,
  patient,
  showToday,
  onPrintSlip,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patient: DeskPatient;
  showToday: boolean;
  onPrintSlip: (apt: DeskAppointment) => void;
}) {
  const name = [patient.firstName, patient.lastName].filter(Boolean).join(' ');
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className={cn(PANEL_WIDTH.md, 'gap-0 overflow-y-auto p-0')}>
        <SheetHeader className="border-b px-6 py-4 pr-14">
          <SheetTitle className="flex items-center gap-2 font-headline text-lg font-bold">
            <Printer className="h-5 w-5 text-primary" />
            Print
          </SheetTitle>
          <SheetDescription>
            {name}
            {patient.mrn ? ` · ${patient.mrn}` : ''}
          </SheetDescription>
        </SheetHeader>
        {/* Mounted only while open, so nothing is fetched for a closed panel. */}
        <PrintBody patient={patient} showToday={showToday} onPrintSlip={onPrintSlip} />
      </SheetContent>
    </Sheet>
  );
}

function PrintBody({
  patient,
  showToday,
  onPrintSlip,
}: {
  patient: DeskPatient;
  showToday: boolean;
  onPrintSlip: (apt: DeskAppointment) => void;
}) {
  const today = useDeskTodayAppointments(patient.id, showToday);
  const receipts = useReceipts({ patientId: patient.id, limit: RECENT });
  const bills = useDeskPatientBills(patient.id);
  const printer = useBillPrinter();

  const withToken = (today.data ?? []).filter((a) => tokenOf(a));
  const issued = (bills.data?.issued ?? []).slice(0, RECENT);

  return (
    <div className="space-y-6 px-6 py-5">
      {showToday && (
        <section className="space-y-2">
          <Title icon={Ticket}>Token slip</Title>
          {today.isLoading ? (
            <Loading />
          ) : withToken.length === 0 ? (
            <p className="text-sm text-muted-foreground">No token issued today.</p>
          ) : (
            withToken.map((apt) => (
              <div key={apt.id} className="flex items-center gap-3 rounded-xl border p-3">
                <span className="inline-flex h-10 min-w-10 items-center justify-center rounded-lg bg-primary/10 px-2 font-headline font-extrabold text-primary">
                  #{tokenOf(apt)}
                </span>
                <p className="min-w-0 flex-1 font-label text-xs text-on-surface-variant">
                  <span className="block text-sm font-bold text-on-surface">{doctorLabel(apt)}</span>
                  {shortTime(apt.startTime)} · {formatDate(apt.appointmentDate)}
                </p>
                <Button size="sm" className="gap-1.5" onClick={() => onPrintSlip(apt)}>
                  <Printer className="h-3.5 w-3.5" />
                  Print slip
                </Button>
              </div>
            ))
          )}
        </section>
      )}

      <section className="space-y-2">
        <Title icon={Receipt}>Payment receipts</Title>
        {receipts.isLoading ? (
          <Loading />
        ) : receipts.isError ? (
          <p className="text-sm text-muted-foreground">Receipts could not be loaded.</p>
        ) : !receipts.data?.data.length ? (
          <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
        ) : (
          receipts.data.data.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border p-3" data-testid="desk-receipt-row">
              <div className="min-w-0 flex-1 font-label text-xs text-on-surface-variant">
                <p className="text-sm font-bold text-on-surface">{r.receiptNumber}</p>
                {formatDate(r.receiptDate)} · {rupees(r.amount)}
                {r.payment?.bill?.billNumber ? ` · Bill ${r.payment.bill.billNumber}` : ''}
                {r.payment?.paymentMethod ? ` · ${r.payment.paymentMethod.replace('_', ' ')}` : ''}
              </div>
              <ReceiptDownloadButton receiptId={r.id} label="Print receipt" />
            </div>
          ))
        )}
      </section>

      <section className="space-y-2">
        <Title icon={Printer}>Bills</Title>
        {bills.isLoading ? (
          <Loading />
        ) : bills.isError ? (
          <p className="text-sm text-muted-foreground">Bills could not be loaded.</p>
        ) : issued.length === 0 ? (
          <p className="text-sm text-muted-foreground">No bills issued yet.</p>
        ) : (
          issued.map((bill) => (
            <BillRow
              key={bill.id}
              bill={bill}
              printing={printer.printingId === bill.id}
              onPrint={() => printer.print(bill)}
            />
          ))
        )}
      </section>
      {printer.dialog}
    </div>
  );
}

function Title({ icon: Icon, children }: { icon: typeof Printer; children: React.ReactNode }) {
  return (
    <h3 className="flex items-center gap-1.5 font-label text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">
      <Icon className="h-3.5 w-3.5" />
      {children}
    </h3>
  );
}

function Loading() {
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" /> Loading…
    </p>
  );
}
