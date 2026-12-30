'use client';

import { useState } from 'react';
import { ArrowRightLeft, AlertTriangle, X } from 'lucide-react';
import {
  Table, TableHeader, TableBody, TableHead, TableRow, TableCell,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDate, formatDateTimeAmPm } from '@/lib/date-utils';
import { useStockTransactions } from '@/hooks/use-inventory';
import { fullName } from '@/lib/person-name';
import { formatDrugQty } from '@/lib/pharmacy-units';

// How a row's source reads, beside its document number.
const SOURCE_LABEL: Record<string, string> = {
  pharmacy_sale: 'Pharmacy sale',
  pharmacy_dispense: 'Dispense',
  stock_transfer: 'Stock transfer',
  ward_issue: 'Ward issue',
  ip_indent: 'IP indent',
  ot_kit: 'OT kit',
  ndps: 'NDPS',
  pharmacy_hold: 'Pre-pack hold',
  vendor_return: 'Vendor return',
};

export default function StockOutPage() {
  // ADMIN-349: the list could be narrowed by period / item, and an empty
  // result said nothing. Dates are India-time days, inclusive (the backend
  // reads a bare date that way, as Detailed Analysis does).
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const filters = {
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
    search: search.trim() || undefined,
  };
  const filtered = !!(filters.fromDate || filters.toDate || filters.search);

  // History of all "out" type transactions (stock_out + expired_removal).
  const outQ = useStockTransactions({ transactionType: 'stock_out', limit: 50, ...filters });
  const expQ = useStockTransactions({ transactionType: 'expired_removal', limit: 50, ...filters });

  const isLoading = outQ.isLoading || expQ.isLoading;
  const isError = outQ.isError || expQ.isError;
  // Merge & sort desc by createdAt
  const records = [
    ...(outQ.data?.data ?? []),
    ...(expQ.data?.data ?? []),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const total = (outQ.data?.meta?.total ?? 0) + (expQ.data?.meta?.total ?? 0);

  const period =
    fromDate && toDate
      ? `between ${formatDate(fromDate)} and ${formatDate(toDate)}`
      : fromDate
        ? `since ${formatDate(fromDate)}`
        : toDate
          ? `up to ${formatDate(toDate)}`
          : '';

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div>
        <h1 className="font-headline text-xl font-bold flex items-center gap-2">
          <ArrowRightLeft className="h-5 w-5" /> Stock Out (history)
        </h1>
        <p className="text-xs text-muted-foreground">
          Auto-recorded when items are dispensed/used. Includes pharmacy sales, issues, transfers and expired-batch removals.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor="so-from" className="text-xs font-medium">From</label>
          <Input id="so-from" type="date" value={fromDate} max={toDate || undefined} onChange={(e) => setFromDate(e.target.value)} className="w-40" />
        </div>
        <div>
          <label htmlFor="so-to" className="text-xs font-medium">To</label>
          <Input id="so-to" type="date" value={toDate} min={fromDate || undefined} onChange={(e) => setToDate(e.target.value)} className="w-40" />
        </div>
        <div>
          <label htmlFor="so-search" className="text-xs font-medium">Item</label>
          <Input id="so-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Item or medicine name" className="w-56" />
        </div>
        {filtered && (
          <Button variant="ghost" size="sm" onClick={() => { setFromDate(''); setToDate(''); setSearch(''); }}>
            <X className="mr-1 h-4 w-4" /> Clear filters
          </Button>
        )}
      </div>

      <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary">
        {isLoading ? (
          <div className="p-4 space-y-2">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : isError ? (
          <EmptyState
            icon={AlertTriangle}
            title="Could not load the outflow"
            description="The stock-out history did not load. Try again in a moment."
          />
        ) : records.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={ArrowRightLeft}
              title="No outflow in this period"
              description={`Nothing left stock${period ? ` ${period}` : ''}${filters.search ? ` for “${filters.search}”` : ''}. Widen the dates or clear the filters.`}
            />
          ) : (
            <EmptyState icon={ArrowRightLeft} title="No outflow yet" description="Stock-out records will appear here." />
          )
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Batch</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Document</TableHead>
                  <TableHead>Performed By</TableHead>
                  <TableHead>When</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium">{t.inventoryItem?.itemName}</TableCell>
                    <TableCell>
                      {t.transactionType === 'expired_removal' ? (
                        <Badge className="bg-red-500/10 text-red-700 border-red-500/20">Expired</Badge>
                      ) : (
                        <Badge className="bg-blue-500/10 text-blue-700 border-blue-500/20">Stock Out</Badge>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{t.batchNumber ?? '-'}</TableCell>
                    <TableCell className="text-sm">{t.department?.name ?? '-'}</TableCell>
                    {/* 345: pharmacy rows in the words of the bill; a generic item in its own unit. */}
                    <TableCell className="text-right">
                      {t.quantityText ??
                        formatDrugQty(t.quantity, { unitOfMeasurement: t.inventoryItem?.unitOfMeasurement })}
                    </TableCell>
                    {/* ADMIN-349: the bill / transfer number, with where it came from. */}
                    <TableCell className="text-xs">
                      {t.documentNumber && <div className="font-mono">{t.documentNumber}</div>}
                      <div className="text-muted-foreground">
                        {t.referenceType ? SOURCE_LABEL[t.referenceType] ?? t.referenceType : '-'}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {t.performer ? fullName(t.performer) : '-'}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTimeAmPm(t.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {total > records.length && (
              <p className="px-4 py-3 border-t text-xs text-muted-foreground">
                Showing the newest {records.length} of {total}. Narrow the dates to see older outflow.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
