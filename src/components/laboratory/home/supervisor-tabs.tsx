'use client';

// Extracted verbatim from the Laboratory home page, which had grown to
// 2,056 lines holding the shell, seven tabs, four dialogs and the shared
// table primitives in one file. No behaviour changed in the move.

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { OutsourceDialog } from '@/components/laboratory/partners/outsource-dialog';
import { apiErrorMessage, useOutsourceLabOrder } from '@/hooks/use-lab-partners';
import { Input } from '@/components/ui/input';
import { useDebounce } from '@/hooks/use-debounce';
import {
  useLabOrders,
  type LabOrder
} from '@/hooks/use-lab';
import { useUsersList } from '@/hooks/use-users';
import { cn } from '@/lib/utils';
import { AcceptOrderDialog } from '@/components/laboratory/home/accept-order-dialog';
import { LoadingRow, PaginationBar, StatusBadge, Th } from '@/components/laboratory/home/lab-table-bits';
import { OrderTable } from '@/components/laboratory/home/order-table';


// ============================================================
// Technicians Tab — workload per technician
// ============================================================
export function TechniciansTab() {
  // Pull active staff users (filter to lab-related roles client-side)
  const usersQ = useUsersList({ limit: 200 });
  const users = usersQ.data?.data ?? [];

  const labStaff = useMemo(
    () =>
      users.filter((u) =>
        u.userRoles?.some((ur) =>
          ['lab_technician', 'lab_supervisor'].includes(ur.role.name),
        ),
      ),
    [users],
  );

  const [selectedTech, setSelectedTech] = useState<string | undefined>(undefined);

  // When a tech is selected, use the server-side `assignedTo` filter (matches SOW: GET /lab/orders?assignedTo=)
  const visibleQuery = useLabOrders(
    selectedTech ? { assignedTo: selectedTech, limit: 50 } : { limit: 50 },
  );
  const visible = selectedTech
    ? visibleQuery.data?.data ?? []
    : (visibleQuery.data?.data ?? []).filter((o) => o.assignedToId);

  // Per-technician workload counts (separate query, all assigned orders, lightweight)
  const workloadQuery = useLabOrders({ limit: 200 });
  const workloadMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of workloadQuery.data?.data ?? []) {
      if (o.assignedToId) m.set(o.assignedToId, (m.get(o.assignedToId) ?? 0) + 1);
    }
    return m;
  }, [workloadQuery.data]);
  const totalAssigned = (workloadQuery.data?.data ?? []).filter((o) => o.assignedToId).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSelectedTech(undefined)}
          className={cn(
            'rounded-full border px-4 py-1.5 text-xs font-medium transition-colors',
            !selectedTech ? 'bg-primary text-white border-primary' : 'bg-surface-container-low',
          )}
        >
          All ({totalAssigned})
        </button>
        {labStaff.map((u) => (
          <button
            key={u.id}
            onClick={() => setSelectedTech(u.id)}
            className={cn(
              'rounded-full border px-4 py-1.5 text-xs font-medium transition-colors',
              selectedTech === u.id ? 'bg-primary text-white border-primary' : 'bg-surface-container-low',
            )}
          >
            {u.firstName} {u.lastName} ({workloadMap.get(u.id) ?? 0})
          </button>
        ))}
      </div>

      <OrderTable
        orders={visible}
        loading={visibleQuery.isLoading || usersQ.isLoading}
        emptyMsg={selectedTech ? 'No orders assigned to this technician.' : 'No orders are currently assigned.'}
        showAssignee
      />
    </div>
  );
}

// ============================================================
// Outsource Tab — third-party orders
// ============================================================
export function OutsourceTab() {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useLabOrders({ outsourced: true, page, limit: 20 });
  const orders = data?.data ?? [];
  // Item 054: send, move, link and bring back in-house.
  const [dialog, setDialog] = useState<{ order: LabOrder | null } | null>(null);
  const outsource = useOutsourceLabOrder();
  const bringBack = (o: LabOrder) =>
    outsource.mutate({ orderId: o.id, partnerLabId: null }, {
      onSuccess: () => toast.success('Order is back in-house'),
      onError: (e) => toast.error(apiErrorMessage(e)),
    });
  const closed = (o: LabOrder) => o.status === 'completed' || o.status === 'cancelled';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Orders sent to outside labs. Prices and the monthly settlement live under{' '}
          <Link href="/laboratory/partners" className="underline">Partner labs</Link>.
        </p>
        <Button size="sm" onClick={() => setDialog({ order: null })}>
          <Send className="mr-1.5 h-4 w-4" /> Send an order to a partner lab
        </Button>
      </div>
      <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-surface-container">
              <Th>Order #</Th>
              <Th>Patient</Th>
              <Th>Third-Party Lab</Th>
              <Th>Tests</Th>
              <Th>Status</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? <LoadingRow span={6} /> : orders.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  <p className="font-medium text-on-surface">No orders have been sent to a partner lab.</p>
                  <p className="mt-1">When a test is run outside, send its order here so the partner’s agreed price goes on their monthly statement.</p>
                  <Button size="sm" className="mt-3" onClick={() => setDialog({ order: null })}>Send an order to a partner lab</Button>
                </td>
              </tr>
            ) : (
              orders.map((o) => (
                <tr key={o.id} className="hover:bg-surface-container-low">
                  <td className="px-4 py-3 font-medium">{o.orderNumber ?? o.id.slice(0, 8)}</td>
                  <td className="px-4 py-3">{o.patient.firstName} {o.patient.lastName}</td>
                  <td className="px-4 py-3">
                    {o.thirdPartyLabName ?? '-'}
                    {!o.partnerLabId && (
                      <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800"
                        title="Typed by hand before partner labs existed, so it is not on any statement">
                        not linked
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">{o.labOrderItems?.length ?? 0}</td>
                  <td className="px-4 py-3"><StatusBadge status={o.status} reportStatus={o.labReport?.status} /></td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {closed(o) ? (
                      <span className="text-xs text-muted-foreground">Order closed</span>
                    ) : (
                      <>
                        <Button size="sm" variant="ghost" onClick={() => setDialog({ order: o })}>
                          {o.partnerLabId ? 'Change partner' : 'Link to partner'}
                        </Button>
                        <Button size="sm" variant="ghost" disabled={outsource.isPending} onClick={() => bringBack(o)}>
                          Bring in-house
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <OutsourceDialog open={!!dialog} order={dialog?.order ?? null} onClose={() => setDialog(null)} />
      {(data?.meta?.totalPages ?? 1) > 1 && (
        <PaginationBar page={page} totalPages={data?.meta?.totalPages ?? 1} onPage={setPage} />
      )}
    </div>
  );
}

// ============================================================
// Order Tab — incoming/un-accepted orders requiring acceptance
// ============================================================
export function IncomingOrderTab() {
  const [page, setPage] = useState(1);
  // Search covers patient, MRN, order number AND test name/code — the API has
  // always filtered on all four, but this tab never offered a box, so a busy
  // intake queue could only be read a page at a time. Debounced so typing a
  // test name does not fire a request per keystroke.
  const [searchInput, setSearchInput] = useState('');
  const search = useDebounce(searchInput, 300);

  // A new search has to start at page 1, or filtering while on page 3 shows an
  // empty table and looks like no matches.
  useEffect(() => {
    setPage(1);
  }, [search]);

  // Intake = orders the lab has not ACCEPTED yet, regardless of how far the
  // sample has moved. Keying this on `status: 'ordered'` dropped an order out of
  // Intake the moment a ward nurse advanced the sample (collected → received),
  // so an un-accepted IP order became un-acceptable: it left Intake but result
  // upload still demanded acceptance ("accept the order first"), a dead end.
  // Filter on acceptance alone; exclude only cancelled orders.
  const { data, isLoading } = useLabOrders({
    accepted: false,
    statuses: 'ordered,sample_collected,in_transit,received,in_progress,completed',
    page,
    limit: 20,
    search: search.trim() || undefined,
  });
  const orders = data?.data ?? [];

  const [acceptFor, setAcceptFor] = useState<LabOrder | null>(null);

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-amber-50 px-4 py-2 text-xs text-amber-900">
        These orders are waiting on the lab. Accepting takes the payment at this counter (or posts
        it to the patient&apos;s stay ledger) and hands the work to a technician.
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search patient, MRN, order no. or test"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="pl-9"
        />
      </div>

      <OrderTable
        orders={orders}
        loading={isLoading}
        emptyMsg="No incoming orders."
        onAccept={setAcceptFor}
        showBill
      />

      <AcceptOrderDialog
        order={acceptFor}
        onOpenChange={(open) => !open && setAcceptFor(null)}
      />

      {(data?.meta?.totalPages ?? 1) > 1 && (
        <PaginationBar page={page} totalPages={data?.meta?.totalPages ?? 1} onPage={setPage} />
      )}
    </div>
  );
}
