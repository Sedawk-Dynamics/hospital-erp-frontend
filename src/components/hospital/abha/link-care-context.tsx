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
import { Badge } from '@/components/ui/badge';
import { Loader2, ShieldPlus } from 'lucide-react';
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
            <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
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
                            <div key={g.hiType} className="rounded-lg border p-3">
                                <div className="mb-2 flex items-center justify-between">
                                    <span className="text-sm font-medium">{g.hiType}</span>
                                    <Badge variant="outline">{g.count}</Badge>
                                </div>
                                <div className="space-y-1.5">
                                    {g.careContexts.map((cc) => (
                                        <label
                                            key={cc.referenceNumber}
                                            className="flex items-center gap-2 text-sm"
                                        >
                                            <input
                                                type="checkbox"
                                                disabled={cc.isLinked}
                                                checked={cc.isLinked || selected.has(cc.referenceNumber)}
                                                onChange={() => toggle(cc.referenceNumber)}
                                            />
                                            <span className={cc.isLinked ? 'text-muted-foreground line-through' : ''}>
                                                {cc.display}
                                            </span>
                                            {cc.isLinked && <Badge variant="secondary" className="ml-auto">Linked</Badge>}
                                        </label>
                                    ))}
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
