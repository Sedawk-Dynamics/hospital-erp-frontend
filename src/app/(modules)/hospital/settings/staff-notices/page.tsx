'use client';

// Item 106: Staff Notices. The Hospital Admin posts a notice to chosen roles
// and/or departments for a date range; staff see it as a banner after login and,
// when asked, confirm "I have read this". The report shows who has and has not.

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeft, Download, Loader2, Megaphone, Pencil, Plus, RotateCcw, Users, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getApiErrorMessage } from '@/lib/utils';
import { downloadCsv } from '@/lib/csv';
import { niceDate, noticeProblems, roleLabel } from '@/lib/staff-notices';
import { usePermissions } from '@/hooks/use-permissions';
import {
  useNoticeReport,
  useNoticeTargets,
  useSaveNotice,
  useStaffNotices,
  useWithdrawNotice,
  type NoticeInput,
  type NoticeState,
  type NoticeTargets,
  type StaffNotice,
} from '@/hooks/use-staff-notices';

const ADMIN_ROLES = ['admin', 'super_admin', 'hospital_manager'];

const STATE: Record<NoticeState, { label: string; className: string }> = {
  showing: { label: 'Showing now', className: 'bg-emerald-100 text-emerald-800' },
  scheduled: { label: 'Starts later', className: 'bg-sky-100 text-sky-800' },
  ended: { label: 'Ended', className: 'bg-slate-200 text-slate-700' },
  withdrawn: { label: 'Withdrawn', className: 'bg-rose-100 text-rose-800' },
};

function audience(n: Pick<StaffNotice, 'targetRoles' | 'targetDepartmentIds'>, targets?: NoticeTargets) {
  const roles = n.targetRoles.map((r) => targets?.roles.find((x) => x.name === r)?.label ?? roleLabel(r));
  const deps = n.targetDepartmentIds.map((id) => targets?.departments.find((d) => d.id === id)?.name ?? 'a department');
  return [...roles, ...deps].join(', ');
}

export default function StaffNoticesPage() {
  const { roleSlug } = usePermissions();
  const isAdmin = ADMIN_ROLES.includes(roleSlug ?? '');
  const { data, isLoading, error } = useStaffNotices();
  const { data: targets } = useNoticeTargets();
  const [editing, setEditing] = useState<StaffNotice | 'new' | null>(null);
  const [withdrawing, setWithdrawing] = useState<StaffNotice | null>(null);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const withdraw = useWithdrawNotice();

  return (
    <div className="max-w-5xl space-y-4 animate-fade-in-up">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Button size="icon" variant="ghost" className="mt-0.5 h-8 w-8" nativeButton={false} render={<Link href="/hospital/settings" aria-label="Back to settings" />}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="flex items-center gap-2 font-headline text-xl font-bold">
              <Megaphone className="h-5 w-5 text-primary" /> Staff Notices
            </h1>
            <p className="text-xs text-muted-foreground">
              Post a notice to chosen roles or departments. Staff it is for see it at the top of the screen after login, from the start date to the end date.
            </p>
          </div>
        </div>
        {isAdmin && (
          <Button onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" /> New notice
          </Button>
        )}
      </div>

      {!isAdmin && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Only the Hospital Admin can post notices.</p>}
      {isLoading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading notices…
        </div>
      )}
      {error && <p className="text-sm text-destructive">{getApiErrorMessage(error, 'Could not load notices')}</p>}

      {data && data.length === 0 && (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <Megaphone className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-2 font-medium">No notices yet</p>
          <p className="text-sm text-muted-foreground">When a policy changes, post it here once instead of messaging staff one by one, and see who has read it.</p>
          {isAdmin && (
            <Button className="mt-3" onClick={() => setEditing('new')}>
              <Plus className="h-4 w-4" /> New notice
            </Button>
          )}
        </div>
      )}

      {data && data.length > 0 && (
        <div className="space-y-2">
          {data.map((n) => (
            <div key={n.id} className="rounded-xl bg-surface-container-lowest p-4 shadow-sanctuary">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-headline font-bold">{n.title}</span>
                    <Badge className={STATE[n.state].className}>{STATE[n.state].label}</Badge>
                    {n.mustAcknowledge && <Badge variant="outline">Must acknowledge</Badge>}
                  </div>
                  <p className="mt-1 line-clamp-2 whitespace-pre-line text-sm text-muted-foreground">{n.message}</p>
                  <div className="mt-1 text-xs text-muted-foreground">
                    For {audience(n, targets)} · {niceDate(n.startDate)} to {niceDate(n.endDate)}
                  </div>
                  {n.state === 'withdrawn' && n.withdrawnReason && <div className="text-xs text-rose-700">Why withdrawn: {n.withdrawnReason}</div>}
                </div>
                <div className="text-right text-sm">
                  <div>
                    <strong>{n.mustAcknowledge ? n.acknowledged : n.read}</strong> of {n.reach} {n.mustAcknowledge ? 'acknowledged' : 'read'}
                  </div>
                  <div className="mt-2 flex justify-end gap-1">
                    <Button size="sm" variant="outline" onClick={() => setReportFor(n.id)}>
                      <Users className="h-4 w-4" /> Who has read it
                    </Button>
                    {isAdmin && n.state !== 'withdrawn' && (
                      <>
                        <Button size="sm" variant="outline" aria-label={`Edit ${n.title}`} onClick={() => setEditing(n)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="outline" aria-label={`Withdraw ${n.title}`} onClick={() => setWithdrawing(n)}>
                          <XCircle className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                    {isAdmin && n.state === 'withdrawn' && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={withdraw.isPending}
                        onClick={() =>
                          withdraw
                            .mutateAsync({ id: n.id, withdraw: false })
                            .then(() => toast.success('Notice brought back'))
                            .catch((e) => toast.error(getApiErrorMessage(e, 'Could not bring it back')))
                        }
                      >
                        <RotateCcw className="h-4 w-4" /> Bring back
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && <NoticeDialog notice={editing === 'new' ? null : editing} targets={targets} onClose={() => setEditing(null)} />}
      {withdrawing && <WithdrawDialog notice={withdrawing} onClose={() => setWithdrawing(null)} />}
      {reportFor && <ReportDialog id={reportFor} targets={targets} onClose={() => setReportFor(null)} />}
    </div>
  );
}

function NoticeDialog({ notice, targets, onClose }: { notice: StaffNotice | null; targets?: NoticeTargets; onClose: () => void }) {
  const save = useSaveNotice();
  const [form, setForm] = useState<NoticeInput>(() =>
    notice
      ? {
          title: notice.title,
          message: notice.message,
          targetRoles: notice.targetRoles,
          targetDepartmentIds: notice.targetDepartmentIds,
          startDate: notice.startDate,
          endDate: notice.endDate,
          mustAcknowledge: notice.mustAcknowledge,
        }
      : { title: '', message: '', targetRoles: [], targetDepartmentIds: [], startDate: '', endDate: '', mustAcknowledge: false },
  );
  const [tried, setTried] = useState(false);
  const problems = noticeProblems(form);
  const set = <K extends keyof NoticeInput>(k: K, v: NoticeInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const toggle = (k: 'targetRoles' | 'targetDepartmentIds', v: string) => set(k, form[k].includes(v) ? form[k].filter((x) => x !== v) : [...form[k], v]);

  const submit = async () => {
    setTried(true);
    if (problems.length) return;
    try {
      await save.mutateAsync({ id: notice?.id, data: { ...form, title: form.title.trim(), message: form.message.trim() } });
      toast.success(notice ? 'Notice saved' : 'Notice posted');
      onClose();
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not save the notice'));
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{notice ? 'Edit notice' : 'New notice'}</DialogTitle>
          <DialogDescription>Staff with any of the chosen roles, or in any of the chosen departments, see it after login between the dates (both days included).</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="n-title">Title</Label>
            <Input id="n-title" value={form.title} maxLength={200} placeholder="New hand-hygiene policy" onChange={(e) => set('title', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="n-message">Message</Label>
            <Textarea id="n-message" rows={5} value={form.message} maxLength={5000} onChange={(e) => set('message', e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="n-start">Start date</Label>
              <Input id="n-start" type="date" value={form.startDate} onChange={(e) => set('startDate', e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="n-end">End date</Label>
              <Input id="n-end" type="date" value={form.endDate} min={form.startDate || undefined} onChange={(e) => set('endDate', e.target.value)} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium">Roles</legend>
              <div className="max-h-48 overflow-y-auto rounded-md border p-2">
                {!targets && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                {targets?.roles.map((r) => (
                  <label key={r.name} className="flex cursor-pointer items-center gap-2 py-0.5 text-sm">
                    <input type="checkbox" checked={form.targetRoles.includes(r.name)} onChange={() => toggle('targetRoles', r.name)} />
                    {r.label === r.name ? roleLabel(r.name) : r.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium">Departments</legend>
              <div className="max-h-48 overflow-y-auto rounded-md border p-2">
                {targets && targets.departments.length === 0 && <p className="text-xs text-muted-foreground">This hospital has no departments set up.</p>}
                {targets?.departments.map((d) => (
                  <label key={d.id} className="flex cursor-pointer items-center gap-2 py-0.5 text-sm">
                    <input type="checkbox" checked={form.targetDepartmentIds.includes(d.id)} onChange={() => toggle('targetDepartmentIds', d.id)} />
                    {d.name}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <label className="flex cursor-pointer items-start gap-2 rounded-md border p-3 text-sm">
            <input type="checkbox" className="mt-0.5" checked={form.mustAcknowledge} onChange={(e) => set('mustAcknowledge', e.target.checked)} />
            <span>
              <strong>Must acknowledge</strong>
              <span className="block text-xs text-muted-foreground">The banner stays until each person presses &ldquo;I have read this&rdquo;. The report shows who has not.</span>
            </span>
          </label>
          {tried && problems.length > 0 && (
            <ul className="list-disc rounded-md bg-rose-50 p-3 pl-7 text-sm text-rose-800">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={save.isPending}>
            {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} {notice ? 'Save' : 'Post notice'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function WithdrawDialog({ notice, onClose }: { notice: StaffNotice; onClose: () => void }) {
  const withdraw = useWithdrawNotice();
  const [reason, setReason] = useState('');
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Withdraw &ldquo;{notice.title}&rdquo;?</DialogTitle>
          <DialogDescription>Staff stop seeing it straight away. Who read it so far is kept, and you can bring it back.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          <Label htmlFor="w-reason">Why</Label>
          <Textarea id="w-reason" value={reason} maxLength={500} placeholder="For example: posted with the wrong date" onChange={(e) => setReason(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={!reason.trim() || withdraw.isPending}
            onClick={() =>
              withdraw
                .mutateAsync({ id: notice.id, withdraw: true, reason: reason.trim() })
                .then(() => {
                  toast.success('Notice withdrawn');
                  onClose();
                })
                .catch((e) => toast.error(getApiErrorMessage(e, 'Could not withdraw it')))
            }
          >
            Withdraw
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

function ReportDialog({ id, targets, onClose }: { id: string; targets?: NoticeTargets; onClose: () => void }) {
  const { data, isLoading, error } = useNoticeReport(id);
  const n = data?.notice;
  const people = data?.people ?? [];
  const notDone = people.filter((p) => !p.done).length;

  const exportCsv = () => {
    if (!n) return;
    downloadCsv(
      `notice-${n.startDate}-${n.title.slice(0, 30).replace(/[^a-z0-9]+/gi, '-')}.csv`,
      people.map((p) => ({
        Name: p.name,
        Role: p.roles.map(roleLabel).join(', '),
        Department: p.departments.join(', '),
        'Read at': p.readAt ? new Date(p.readAt).toLocaleString('en-IN') : '',
        ...(n.mustAcknowledge ? { 'Acknowledged at': p.acknowledgedAt ? new Date(p.acknowledgedAt).toLocaleString('en-IN') : '' } : {}),
        Status: p.done ? (n.mustAcknowledge ? 'Acknowledged' : 'Read') : n.mustAcknowledge ? (p.readAt ? 'Seen, not acknowledged' : 'Not seen yet') : 'Not read yet',
      })),
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{n ? n.title : 'Who has read it'}</DialogTitle>
          {n && (
            <DialogDescription>
              For {audience(n, targets)} · {niceDate(n.startDate)} to {niceDate(n.endDate)}
              {n.mustAcknowledge ? ' · must be acknowledged' : ''}
            </DialogDescription>
          )}
        </DialogHeader>
        {isLoading && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        )}
        {error && <p className="text-sm text-destructive">{getApiErrorMessage(error, 'Could not load the report')}</p>}
        {n && (
          <>
            <p className="text-sm">
              <strong>{people.length - notDone}</strong> of {people.length} {n.mustAcknowledge ? 'have acknowledged' : 'have read it'}
              {notDone > 0 && (
                <>
                  {' '}
                  · <span className="text-rose-700">{notDone} not yet</span>
                </>
              )}
            </p>
            {people.length === 0 ? (
              <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">No active staff have the chosen roles or departments.</p>
            ) : (
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="border-b text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-2 py-1.5">Name</th>
                      <th className="px-2 py-1.5">Role / department</th>
                      <th className="px-2 py-1.5">Read</th>
                      {n.mustAcknowledge && <th className="px-2 py-1.5">Acknowledged</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {people.map((p) => (
                      <tr key={p.userId} className={`border-b last:border-0 ${p.done ? '' : 'bg-rose-50/60'}`}>
                        <td className="px-2 py-1.5 font-medium">{p.name}</td>
                        <td className="px-2 py-1.5 text-xs">{[...p.roles.map(roleLabel), ...p.departments].join(' · ')}</td>
                        <td className="px-2 py-1.5 whitespace-nowrap">{when(p.readAt)}</td>
                        {n.mustAcknowledge && <td className="px-2 py-1.5 whitespace-nowrap">{p.acknowledgedAt ? when(p.acknowledgedAt) : <span className="text-rose-700">Not yet</span>}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={exportCsv} disabled={!n || people.length === 0}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          <Button onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
