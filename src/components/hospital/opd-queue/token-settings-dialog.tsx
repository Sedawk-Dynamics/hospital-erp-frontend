'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getApiErrorMessage } from '@/lib/utils';
import { useQueueSettings, useSaveQueueSettings, type QueueSettings } from '@/hooks/use-opd-queue';

// Item 024: token settings. Only the hospital's admin opens this (the server
// refuses anyone else). A prefix change applies to tokens issued after it;
// tokens already given keep their number.

const PREFIX_RULE = /^[A-Z0-9]{0,5}$/;

export function TokenSettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const settings = useQueueSettings(open);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Token settings</DialogTitle>
          <DialogDescription>How OPD tokens are numbered and given, and each doctor&apos;s room and prefix.</DialogDescription>
        </DialogHeader>
        {settings.isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : settings.isError || !settings.data ? (
          <p className="text-sm text-destructive">{getApiErrorMessage(settings.error, 'Could not load the token settings')}</p>
        ) : (
          // Keyed on the saved time, so the form starts from the saved values
          // each time they change.
          <TokenSettingsForm key={settings.data.updatedAt ?? 'new'} saved={settings.data} onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

type DoctorRow = { opdRoom: string; tokenPrefix: string };

/** Doctors whose own prefix is the same as another's (both would call "A-001"). */
export function clashingPrefixes(rows: Record<string, DoctorRow>): Set<string> {
  const seen = new Map<string, string[]>();
  for (const [doctorId, r] of Object.entries(rows)) {
    const p = r.tokenPrefix.trim();
    if (p) seen.set(p, [...(seen.get(p) ?? []), doctorId]);
  }
  return new Set([...seen.values()].filter((ids) => ids.length > 1).flat());
}

function TokenSettingsForm({ saved, onDone }: { saved: QueueSettings; onDone: () => void }) {
  const save = useSaveQueueSettings();
  const [prefix, setPrefix] = useState(saved.tokenPrefix);
  const [issueAtCheckIn, setIssueAtCheckIn] = useState(saved.issueAtCheckIn);
  const [rows, setRows] = useState<Record<string, DoctorRow>>(() =>
    Object.fromEntries(saved.doctors.map((d) => [d.doctorId, { opdRoom: d.opdRoom, tokenPrefix: d.tokenPrefix ?? '' }])),
  );

  const prefixOk = PREFIX_RULE.test(prefix);
  const badDoctorPrefix = Object.values(rows).some((r) => !PREFIX_RULE.test(r.tokenPrefix));
  const clashes = clashingPrefixes(rows);
  const canSave = prefixOk && !badDoctorPrefix && clashes.size === 0;

  const setRow = (doctorId: string, patch: Partial<DoctorRow>) =>
    setRows((all) => ({ ...all, [doctorId]: { ...all[doctorId], ...patch } }));

  const onSave = async () => {
    if (!canSave) return;
    const changed = saved.doctors.flatMap((d) => {
      const r = rows[d.doctorId];
      const room = r.opdRoom.trim();
      const own = r.tokenPrefix.trim();
      const item: { doctorId: string; opdRoom?: string; tokenPrefix?: string } = { doctorId: d.doctorId };
      if (room !== d.opdRoom) item.opdRoom = room;
      if (own !== (d.tokenPrefix ?? '')) item.tokenPrefix = own;
      return Object.keys(item).length > 1 ? [item] : [];
    });
    try {
      await save.mutateAsync({ tokenPrefix: prefix, issueAtCheckIn, rooms: changed });
      toast.success('Token settings saved');
      onDone();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not save the token settings'));
    }
  };

  return (
    <>
      <div className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="token-prefix">Hospital token prefix (optional)</Label>
          <Input
            id="token-prefix"
            value={prefix}
            maxLength={5}
            placeholder="e.g. OPD"
            onChange={(e) => setPrefix(e.target.value.toUpperCase())}
            aria-invalid={!prefixOk}
          />
          <p className={prefixOk ? 'text-xs text-muted-foreground' : 'text-xs text-destructive'}>
            {prefixOk
              ? `Used for doctors without their own prefix: ${prefix ? `${prefix}-005` : '005'}. Tokens already given keep their number.`
              : 'Use only letters A–Z and digits, up to 5.'}
          </p>
        </div>

        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4"
            checked={issueAtCheckIn}
            onChange={(e) => setIssueAtCheckIn(e.target.checked)}
          />
          <span>
            Give a token when a booked patient checks in
            <span className="block text-xs text-muted-foreground">
              Walk-ins always get a token. Turn this off only if the front desk gives tokens by hand.
            </span>
          </span>
        </label>

        <div className="space-y-2">
          <p className="text-sm font-medium">Doctors</p>
          <p className="text-xs text-muted-foreground">
            Each doctor has their own line starting at 001. Give each doctor a different prefix (for example A, B, C)
            so patients of two doctors never hold the same token.
          </p>
          <div className="flex items-center gap-3 px-0.5 text-xs font-medium text-muted-foreground">
            <span className="flex-1">Doctor</span>
            <span className="w-28">Room</span>
            <span className="w-20">Prefix</span>
            <span className="w-20">Looks like</span>
          </div>
          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {saved.doctors.map((d) => {
              const r = rows[d.doctorId];
              const own = r.tokenPrefix.trim();
              const shown = own || prefix;
              const clash = clashes.has(d.doctorId);
              const bad = !PREFIX_RULE.test(r.tokenPrefix);
              return (
                <div key={d.doctorId} className="flex items-center gap-3">
                  <span className="flex-1 truncate text-sm">{d.name}</span>
                  <Input
                    aria-label={`Room for ${d.name}`}
                    className="w-28"
                    maxLength={50}
                    placeholder="Room"
                    value={r.opdRoom}
                    onChange={(e) => setRow(d.doctorId, { opdRoom: e.target.value })}
                  />
                  <Input
                    aria-label={`Token prefix for ${d.name}`}
                    className="w-20"
                    maxLength={5}
                    placeholder={prefix || '—'}
                    value={r.tokenPrefix}
                    onChange={(e) => setRow(d.doctorId, { tokenPrefix: e.target.value.toUpperCase() })}
                    aria-invalid={clash || bad}
                  />
                  <span className="w-20 font-mono text-xs text-muted-foreground">{shown ? `${shown}-001` : '001'}</span>
                </div>
              );
            })}
            {saved.doctors.length === 0 && <p className="text-sm text-muted-foreground">No active doctors.</p>}
          </div>
          {clashes.size > 0 && (
            <p className="text-xs text-destructive" role="alert">
              Two doctors have the same prefix, so both would call the same token. Give each doctor a different prefix.
            </p>
          )}
          {badDoctorPrefix && <p className="text-xs text-destructive">A prefix can only be letters A–Z and digits, up to 5.</p>}
        </div>
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button onClick={onSave} disabled={!canSave || save.isPending}>
          {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          Save
        </Button>
      </DialogFooter>
    </>
  );
}
