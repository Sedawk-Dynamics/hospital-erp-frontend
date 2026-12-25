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
    const groups = data?.records ?? [];

    console.log(data)

    // multiselect: set of selected care-context reference numbers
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

    // Build the link/carecontext payload (grouped by hiType) from the selected refs.
    const handleLink = async () => {
        if (!patient || selectedCount === 0) return;
        const payload = groups
            .map((g) => {
                const picked = g.careContexts.filter((c) => selected.has(c.referenceNumber));
                return {
                    referenceNumber: g.referenceNumber,
                    display: g.display,
                    hiType: g.hiType,
                    count: picked.length,
                    careContexts: picked.map((c) => ({ referenceNumber: c.referenceNumber, display: c.display })),
                };
            })
            .filter((g) => g.count > 0);

        if (payload.length === 0) return;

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
            <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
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

                {!isLoading && !isError && groups.length === 0 && (
                    <p className="py-8 text-center text-sm text-muted-foreground">No records available to link.</p>
                )}

                {!isLoading && !isError && groups.length > 0 && (
                    <div className="space-y-4">
                        {groups.map((g) => (
                            <div key={g.hiType}>
                                <div className="mb-1.5 flex items-center gap-2">
                                    <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">HI Type:</span>
                                    <span className="text-sm font-semibold">{g.hiType}</span>
                                    <span className="text-xs text-muted-foreground">({g.count})</span>
                                </div>
                                <div className="space-y-1 grid grid-cols-2 gap-4">
                                    {g.careContexts.map((cc) => {
                                        const isSel = selected.has(cc.referenceNumber);
                                        return (
                                            <button
                                                key={cc.referenceNumber}
                                                type="button"
                                                disabled={cc.isLinked}
                                                onClick={() => toggle(cc.referenceNumber)}
                                                className={cn(
                                                    'flex w-full items-center gap-2.5 rounded-md border px-3 py-2 text-left text-sm transition',
                                                    cc.isLinked
                                                        ? 'cursor-not-allowed border-muted bg-muted/30 text-muted-foreground'
                                                        : isSel
                                                            ? 'border-primary bg-primary/5'
                                                            : 'hover:bg-muted/50',
                                                )}
                                            >
                                                <span
                                                    className={cn(
                                                        'flex size-4 shrink-0 items-center justify-center rounded border',
                                                        cc.isLinked
                                                            ? 'border-muted-foreground/40 bg-muted'
                                                            : isSel
                                                                ? 'border-primary bg-primary text-primary-foreground'
                                                                : 'border-muted-foreground/40',
                                                    )}
                                                >
                                                    {(cc.isLinked || isSel) && <Check className="size-3" />}
                                                </span>
                                                <span className="flex-1">{cc.display}</span>
                                                {cc.isLinked && (
                                                    <span className="text-xs text-muted-foreground">Linked</span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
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
