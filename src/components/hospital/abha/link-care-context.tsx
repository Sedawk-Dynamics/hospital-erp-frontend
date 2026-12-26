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
import { useLinkableRecords, useLinkCareContext } from '@/hooks/use-abdm';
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
        const picked = records.filter((r) => selected.has(r.referenceNumber) && !r.isLinked);
        if (picked.length === 0) return;

        const byType = new Map<string, typeof picked>();
        for (const r of picked) {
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

        try {
            await linkCareContext.mutateAsync({
                abhaAddress: patient.abhaAddress,
                abhaNumber: patient.abhaNumber ? Number(String(patient.abhaNumber).replace(/\D/g, '')) : undefined,
                hipId: DEFAULT_HIP_ID,
                patient: payload,
            });
            toast.success('Records submitted for linking to ABHA.');
            setSelected(new Set());
            onOpenChange(false);
        } catch (e) {
            toast.error(getApiErrorMessage(e, 'Failed to link records'));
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
                            const isSel = selected.has(r.referenceNumber);
                            return (
                                <button
                                    key={r.referenceNumber}
                                    type="button"
                                    disabled={r.isLinked}
                                    onClick={() => toggle(r.referenceNumber)}
                                    className={cn(
                                        'flex w-full items-start gap-2.5 rounded-md border px-3 py-2.5 text-left transition',
                                        r.isLinked
                                            ? 'cursor-not-allowed border-muted bg-muted/30 text-muted-foreground'
                                            : isSel
                                                ? 'border-primary bg-primary/5'
                                                : 'hover:bg-muted/50',
                                    )}
                                >
                                    <span
                                        className={cn(
                                            'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border',
                                            r.isLinked
                                                ? 'border-muted-foreground/40 bg-muted'
                                                : isSel
                                                    ? 'border-primary bg-primary text-primary-foreground'
                                                    : 'border-muted-foreground/40',
                                        )}
                                    >
                                        {(r.isLinked || isSel) && <Check className="size-3" />}
                                    </span>
                                    <span className="flex-1">
                                        <span className="flex items-center gap-2">
                                            <span className="text-sm font-medium">{r.display}</span>
                                            {r.isLinked && <span className="text-xs text-muted-foreground">Linked</span>}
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
                        disabled={selectedCount === 0 || linkCareContext.isPending}
                    >
                        {linkCareContext.isPending ? 'Linking…' : `Link Records (${selectedCount})`}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
