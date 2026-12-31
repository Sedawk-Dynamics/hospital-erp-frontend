'use client';

// Item 106: notices for this member of staff, shown at the top of every page
// after login while they are running.
//   • "Must acknowledge": stays until "I have read this" is pressed. Being shown
//     counts as read, so the report can tell "seen" from "acknowledged".
//   • Otherwise: stays until "Got it", which counts as read.

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CheckCheck, ChevronDown, ChevronUp, Loader2, Megaphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getApiErrorMessage } from '@/lib/utils';
import { useAcknowledgeNotice, useMarkNoticeRead, useMyNotices, type MyNotice } from '@/hooks/use-staff-notices';

/** The notices still waiting on this person. */
export function pendingNotices(rows: MyNotice[]) {
  return rows.filter((n) => (n.mustAcknowledge ? !n.acknowledgedAt : !n.readAt));
}

export function StaffNoticeBanner({ enabled = true }: { enabled?: boolean }) {
  const { data } = useMyNotices(enabled);
  const markRead = useMarkNoticeRead();
  const ack = useAcknowledgeNotice();
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const marked = useRef(new Set<string>());

  const pending = pendingNotices(data ?? []);

  // A notice that must be acknowledged has been seen once it is on screen.
  useEffect(() => {
    for (const n of pending) {
      if (n.mustAcknowledge && !n.readAt && !marked.current.has(n.id)) {
        marked.current.add(n.id);
        markRead.mutate(n.id);
      }
    }
  }, [pending, markRead]);

  if (pending.length === 0) return null;

  const act = async (n: MyNotice) => {
    setBusy(n.id);
    try {
      if (n.mustAcknowledge) {
        await ack.mutateAsync(n.id);
        toast.success('Thank you. Your acknowledgement is recorded.');
      } else {
        await markRead.mutateAsync(n.id);
      }
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not save that. Please try again.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mb-4 space-y-2" aria-label="Staff notices">
      {pending.map((n) => {
        const long = n.message.length > 220;
        const expanded = open[n.id] || !long;
        return (
          <div
            key={n.id}
            role={n.mustAcknowledge ? 'alert' : 'status'}
            className={`rounded-xl border px-4 py-3 shadow-sm ${n.mustAcknowledge ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-sky-200 bg-sky-50 text-sky-950'}`}
          >
            <div className="flex flex-wrap items-start gap-3">
              <Megaphone className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-headline font-bold">{n.title}</div>
                <p className={`whitespace-pre-line text-sm ${expanded ? '' : 'line-clamp-2'}`}>{n.message}</p>
                {long && (
                  <button type="button" className="mt-1 inline-flex items-center gap-1 text-xs font-medium underline" onClick={() => setOpen((o) => ({ ...o, [n.id]: !expanded }))}>
                    {expanded ? (
                      <>
                        Show less <ChevronUp className="h-3 w-3" />
                      </>
                    ) : (
                      <>
                        Read the full notice <ChevronDown className="h-3 w-3" />
                      </>
                    )}
                  </button>
                )}
              </div>
              <Button size="sm" variant={n.mustAcknowledge ? 'default' : 'outline'} disabled={busy === n.id} onClick={() => act(n)}>
                {busy === n.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />}
                {n.mustAcknowledge ? 'I have read this' : 'Got it'}
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
