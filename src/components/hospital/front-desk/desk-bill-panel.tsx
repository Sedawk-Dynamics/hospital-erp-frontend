'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Banknote, FilePlus2, FileText, IndianRupee, Loader2, Printer, Wallet } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatDate } from '@/lib/date-utils';
import { rupees } from '@/lib/follow-up-fee';
import { PANEL_WIDTH } from '@/components/shared/panel-shell';
import { openBillDocumentPdf, useAdvanceBalance } from '@/hooks/use-hospital';
import {
  doctorLabel,
  isLiveAppointment,
  shortTime,
  useDeskPatientBills,
  useDeskTodayAppointments,
  type DeskBill,
  type DeskPatient,
} from '@/hooks/use-front-desk';
import { CollectBillPaymentDialog } from '@/components/hospital/billing/collect-bill-payment-dialog';
import { BillPrintDialog } from '@/components/hospital/billing/bill-print-dialog';
import {
  AppointmentRowActions,
  type AppointmentRowLike,
} from '@/components/hospital/appointment-row-actions';

// The cash counter for one patient: today's consultation fee, every issued
// bill that is still owed, and drafts that were started but not issued.

const STATUS_LABEL: Record<string, string> = {
  pending: 'Unpaid',
  partially_paid: 'Part paid',
  paid: 'Paid',
  draft: 'Draft',
  refunded: 'Refunded',
};

/** Print a bill: the stay document for an admission, the counter bill otherwise. */
export function useBillPrinter() {
  const [printingId, setPrintingId] = useState<string | null>(null);
  const [admissionId, setAdmissionId] = useState<string | null>(null);

  const print = async (bill: Pick<DeskBill, 'id' | 'admissionId'>) => {
    if (bill.admissionId) {
      setAdmissionId(bill.admissionId);
      return;
    }
    setPrintingId(bill.id);
    try {
      await openBillDocumentPdf(bill.id);
    } catch {
      toast.error('Could not open the bill to print');
    } finally {
      setPrintingId(null);
    }
  };

  const dialog = (
    <BillPrintDialog
      admissionId={admissionId}
      open={!!admissionId}
      onOpenChange={(o) => {
        if (!o) setAdmissionId(null);
      }}
    />
  );

  return { print, printingId, dialog };
}

export function DeskBillPanel({
  open,
  onOpenChange,
  patient,
  showToday,
  canCollect,
  canCreateBill,
  onNewBill,
  onContinueDraft,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patient: DeskPatient;
  /** The user may read appointments, so today's consultation fee can be shown. */
  showToday: boolean;
  canCollect: boolean;
  canCreateBill: boolean;
  onNewBill: () => void;
  onContinueDraft: (billId: string) => void;
  onChanged: () => void;
}) {
  const bills = useDeskPatientBills(patient.id, open);
  const today = useDeskTodayAppointments(patient.id, open && showToday);
  const { data: advance } = useAdvanceBalance(open ? patient.id : null);
  const [collecting, setCollecting] = useState<DeskBill | null>(null);
  const printer = useBillPrinter();

  const name = [patient.firstName, patient.lastName].filter(Boolean).join(' ');
  // Live visits with a fee still to take — including ones with no bill yet,
  // which is how a booking made without payment looks.
  const feeDue = (today.data ?? []).filter(
    (a) => isLiveAppointment(a) && (!a.paymentInfo || a.paymentInfo.balanceDue > 0),
  );
  const dues = bills.data;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className={cn(PANEL_WIDTH.lg, 'gap-0 overflow-y-auto p-0')}>
        <SheetHeader className="border-b px-6 py-4 pr-14">
          <SheetTitle className="flex items-center gap-2 font-headline text-lg font-bold">
            <IndianRupee className="h-5 w-5 text-primary" />
            Bill & collect
          </SheetTitle>
          <SheetDescription>
            {name}
            {patient.mrn ? ` · ${patient.mrn}` : ''}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 px-6 py-5">
          {/* What they owe, in one line. */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              className={cn(
                'rounded-xl border px-4 py-3',
                dues && dues.outstanding > 0 ? 'border-red-300 bg-red-50 dark:bg-red-950/40' : 'border-emerald-200 bg-emerald-50/60 dark:bg-emerald-950/30',
              )}
            >
              <p className="font-label text-[10px] font-semibold uppercase tracking-widest text-on-surface-variant">Due on bills</p>
              <p className="font-headline text-2xl font-extrabold" data-testid="desk-bill-outstanding">
                {bills.isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : rupees(dues?.outstanding ?? 0)}
              </p>
            </div>
            {!!advance?.balance && advance.balance > 0 && (
              <div className="rounded-xl border px-4 py-3">
                <p className="flex items-center gap-1 font-label text-[10px] font-semibold uppercase tracking-widest text-on-surface-variant">
                  <Wallet className="h-3 w-3" /> Advance on deposit
                </p>
                <p className="font-headline text-2xl font-extrabold">{rupees(advance.balance)}</p>
              </div>
            )}
          </div>

          {/* Today's consultation fee. The row actions raise the bill and take the money. */}
          {showToday && feeDue.length > 0 && (
            <section className="space-y-2">
              <SectionTitle>Today’s consultation</SectionTitle>
              {feeDue.map((apt) => (
                <div key={apt.id} className="flex flex-wrap items-center gap-3 rounded-xl border p-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-label text-sm font-bold">{doctorLabel(apt)}</p>
                    <p className="font-label text-xs text-on-surface-variant">
                      {shortTime(apt.startTime)} ·{' '}
                      {apt.paymentInfo ? `${rupees(apt.paymentInfo.balanceDue)} to collect` : 'Bill not raised yet'}
                    </p>
                  </div>
                  <AppointmentRowActions appointment={apt as unknown as AppointmentRowLike} onChanged={onChanged} />
                </div>
              ))}
            </section>
          )}

          <section className="space-y-2">
            <SectionTitle>Unpaid bills</SectionTitle>
            {bills.isLoading ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading bills…
              </p>
            ) : bills.isError ? (
              <div className="space-y-2 text-sm">
                <p>The bills could not be loaded.</p>
                <Button size="sm" variant="outline" onClick={() => bills.refetch()}>
                  Try again
                </Button>
              </div>
            ) : !dues?.unpaid.length ? (
              <p className="text-sm text-muted-foreground">Nothing owed on any issued bill.</p>
            ) : (
              dues.unpaid.map((bill) => (
                <BillRow
                  key={bill.id}
                  bill={bill}
                  printing={printer.printingId === bill.id}
                  onPrint={() => printer.print(bill)}
                  action={
                    canCollect ? (
                      <Button
                        size="sm"
                        className="gap-1.5 bg-amber-600 text-white hover:bg-amber-700"
                        onClick={() => setCollecting(bill)}
                      >
                        <Banknote className="h-3.5 w-3.5" />
                        Collect {rupees(bill.balanceDue)}
                      </Button>
                    ) : null
                  }
                />
              ))
            )}
          </section>

          {!!dues?.drafts.length && (
            <section className="space-y-2">
              <SectionTitle>Draft bills — not issued yet</SectionTitle>
              {dues.drafts.map((bill) => (
                <BillRow
                  key={bill.id}
                  bill={bill}
                  action={
                    canCreateBill ? (
                      <Button size="sm" variant="outline" onClick={() => onContinueDraft(bill.id)}>
                        Continue
                      </Button>
                    ) : null
                  }
                />
              ))}
            </section>
          )}

          {canCreateBill && (
            <div className="border-t pt-4">
              <Button variant="outline" className="w-full gap-2" onClick={onNewBill}>
                <FilePlus2 className="h-4 w-4" />
                New bill — services, lab, pharmacy, procedures
              </Button>
            </div>
          )}
        </div>

        {/* Inside the panel, so they open over it rather than closing it. */}
        <CollectBillPaymentDialog
          open={!!collecting}
          onOpenChange={(o) => {
            if (!o) setCollecting(null);
          }}
          bill={
            collecting
              ? {
                  id: collecting.id,
                  billNumber: collecting.billNumber,
                  balanceDue: collecting.balanceDue,
                  patientName: name,
                  patientId: patient.id,
                }
              : null
          }
          onCollected={() => {
            setCollecting(null);
            onChanged();
          }}
        />
        {printer.dialog}
      </SheetContent>
    </Sheet>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="font-label text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">{children}</h3>
  );
}

export function BillRow({
  bill,
  action,
  printing = false,
  onPrint,
}: {
  bill: DeskBill;
  action?: React.ReactNode;
  printing?: boolean;
  onPrint?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border p-3" data-testid="desk-bill-row">
      <FileText className="h-4 w-4 shrink-0 text-on-surface-variant" />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 font-label text-sm font-bold">
          {bill.billNumber}
          <Badge variant="secondary" className="text-[10px]">
            {STATUS_LABEL[bill.status] ?? bill.status}
          </Badge>
          {bill.admissionId && <Badge variant="outline" className="text-[10px]">IP</Badge>}
        </p>
        <p className="font-label text-xs text-on-surface-variant">
          {formatDate(bill.billDate ?? bill.createdAt)} · Total {rupees(bill.totalAmount)}
          {bill.amountPaid > 0 ? ` · Paid ${rupees(bill.amountPaid)}` : ''}
          {bill.balanceDue > 0 ? ` · Due ${rupees(bill.balanceDue)}` : ''}
        </p>
      </div>
      {onPrint && (
        <Button size="sm" variant="ghost" className="gap-1.5" onClick={onPrint} disabled={printing}>
          {printing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
          Print
        </Button>
      )}
      {action}
    </div>
  );
}
