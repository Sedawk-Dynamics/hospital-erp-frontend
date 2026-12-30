'use client';

import { useMemo, useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2, ShieldPlus, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';
import { useLinkableRecords, useLinkCareContext, useNotifyCareContext } from '@/hooks/use-abdm';
import type { Patient } from '@/types';

const DEFAULT_HIP_ID = 'IN2410002937'; // TODO: resolve per facility

interface LinkCareContextDialogProps {
    patient: Patient | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function LinkCareContextDialog({ patient, open, onOpenChange }: LinkCareContextDialogProps) {
    const { data, isLoading, isError, refetch } = useLinkableRecords(patient?.id ?? null, open);
    const linkCareContext = useLinkCareContext();
    const notifyCareContext = useNotifyCareContext();
    const records = data ?? [];

    // multiselect: set of selected encounter reference numbers (visit/admission id)
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const toggle = (ref: string) =>
        setSelected((prev) => {
            const next = new Set(prev);
            next.has(ref) ? next.delete(ref) : next.add(ref);
            return next;
        });
    const selectedCount = selected.size;

    const patientName = useMemo(
        () => [patient?.firstName, patient?.lastName].filter(Boolean).join(' '),
        [patient],
    );

    const handleLink = async () => {
        if (!patient || selectedCount === 0) return;
        const statusOf = (r: (typeof records)[number]) => r.status ?? (r.isLinked ? 'LINKED' : 'NEW');
        const picked = records.filter((r) => selected.has(r.referenceNumber) && statusOf(r) !== 'LINKED');
        if (picked.length === 0) return;

        // NEW → link/carecontext ; UPDATED → link/context/notify
        const fresh = picked.filter((r) => statusOf(r) === 'NEW');
        const updated = picked.filter((r) => statusOf(r) === 'UPDATED');

        try {
            // 1) link the brand-new encounters, grouped by representative hiType
            if (fresh.length > 0) {
                const byType = new Map<string, typeof fresh>();
                for (const r of fresh) {
                    if (!byType.has(r.hiType)) byType.set(r.hiType, []);
                    byType.get(r.hiType)!.push(r);
                }
                const payload = [...byType.entries()].map(([hiType, recs]) => ({
                    referenceNumber: patient.id,            // patient identifier at the HIP
                    display: patientName || patient.id,
                    hiType,
                    count: recs.length,
                    careContexts: recs.map((r) => ({ referenceNumber: r.referenceNumber, display: r.display })),
                }));
                await linkCareContext.mutateAsync({
                    abhaAddress: patient.abhaAddress,
                    abhaNumber: patient.abhaNumber ? Number(String(patient.abhaNumber).replace(/\D/g, '')) : undefined,
                    hipId: DEFAULT_HIP_ID,
                    patient: payload,
                });
            }

            // 2) notify each already-linked encounter that gained records (one call per encounter)
            for (const r of updated) {
                await notifyCareContext.mutateAsync({
                    hipId: DEFAULT_HIP_ID,
                    notification: {
                        patient: patient.abhaAddress ?? '',
                        careContext: { patientReference: patient.id, careContextReference: r.referenceNumber },
                        hiTypes: r.includes.length ? r.includes : [r.hiType],
                        date: r.lastUpdated ?? r.date,
                    },
                });
            }

            const parts: string[] = [];
            if (fresh.length) parts.push(`${fresh.length} linked`);
            if (updated.length) parts.push(`${updated.length} update${updated.length > 1 ? 's' : ''} notified`);
            toast.success(`Records submitted to ABHA (${parts.join(', ')}).`);
            setSelected(new Set());
            onOpenChange(false);
        } catch (e) {
            toast.error(getApiErrorMessage(e, 'Failed to push records'));
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <ShieldPlus className="size-4" />
                        Push Records to ABHA
                    </DialogTitle>
                    <DialogDescription>
                        {patientName ? `${patientName} · ${patient?.abhaAddress ?? ''}` : 'Select records to link.'}
                    </DialogDescription>
                </DialogHeader>

                {isLoading && (
                    <div className="flex items-center justify-center py-10 text-muted-foreground">
                        <Loader2 className="size-5 animate-spin" />
                    </div>
                )}

                {isError && (
                    <div className="py-6 text-center text-sm text-destructive">
                        Failed to load records.
                        <Button variant="link" size="sm" onClick={() => refetch()}>Retry</Button>
                    </div>
                )}

                {!isLoading && !isError && records.length === 0 && (
                    <p className="py-8 text-center text-sm text-muted-foreground">No records available to link.</p>
                )}

                {!isLoading && !isError && records.length > 0 && (
                    <div className="grid grid-cols-1 gap-3 ">
                        {records.map((r) => {
                            // fall back to isLinked when the backend hasn't sent status yet
                            const status = r.status ?? (r.isLinked ? 'LINKED' : 'NEW');
                            const selectable = status !== 'LINKED';
                            const isSel = selected.has(r.referenceNumber);
                            return (
                                <button
                                    key={r.referenceNumber}
                                    type="button"
                                    disabled={!selectable}
                                    onClick={() => toggle(r.referenceNumber)}
                                    className={cn(
                                        'flex w-full items-start gap-2.5 rounded-md border px-3 py-2.5 text-left transition',
                                        !selectable
                                            ? 'cursor-not-allowed border-muted bg-muted/30 text-muted-foreground'
                                            : isSel
                                                ? 'border-primary bg-primary/5'
                                                : 'hover:bg-muted/50',
                                    )}
                                >
                                    <span
                                        className={cn(
                                            'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border',
                                            !selectable
                                                ? 'border-muted-foreground/40 bg-muted'
                                                : isSel
                                                    ? 'border-primary bg-primary text-primary-foreground'
                                                    : 'border-muted-foreground/40',
                                        )}
                                    >
                                        {(status === 'LINKED' || isSel) && <Check className="size-3" />}
                                    </span>
                                    <span className="flex-1">
                                        <span className="flex items-center gap-2">
                                            <span className="text-sm font-medium">{r.display}</span>
                                            {status === 'LINKED' && (
                                                <span className="rounded-full bg-green-500/15 px-2 py-0.5 text-[10px] font-medium text-green-700 dark:text-green-400">
                                                    Linked
                                                </span>
                                            )}
                                            {status === 'UPDATED' && (
                                                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                                                    Updated
                                                </span>
                                            )}
                                        </span>
                                        {r.includes.length > 0 && (
                                            <span className="mt-0.5 block text-xs text-muted-foreground">
                                                Includes: {r.includes.join(', ')}
                                            </span>
                                        )}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                )}

                <div className="mt-4 flex justify-end gap-2">
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button
                        onClick={handleLink}
                        disabled={selectedCount === 0 || linkCareContext.isPending || notifyCareContext.isPending}
                    >
                        {linkCareContext.isPending || notifyCareContext.isPending
                            ? 'Pushing…'
                            : `Push Selected (${selectedCount})`}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
