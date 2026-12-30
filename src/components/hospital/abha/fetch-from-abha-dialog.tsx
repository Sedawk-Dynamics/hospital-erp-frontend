'use client';

import { useMemo } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { DownloadCloud } from 'lucide-react';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { toast } from 'sonner';
import type { Patient } from '@/types';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
    fetchFromAbhaSchema,
    FetchFromAbhaType,
    HI_TYPES,
    PURPOSES,
} from '@/lib/schema/fetch-from-abha-schema';
import { useRequestConsent } from '@/hooks/use-abdm';
import { useQueryClient } from '@tanstack/react-query';

const todayISO = () => new Date().toISOString().slice(0, 10);
const yearAgoISO = () => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 1);
    return d.toISOString().slice(0, 10);
};
const yearAheadISO = () => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.toISOString().slice(0, 10);
};

interface FetchFromAbhaDialogProps {
    patient: Patient | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function FetchFromAbhaDialog({ patient, open, onOpenChange }: FetchFromAbhaDialogProps) {
    const fetchfromAbhaForm = useForm<FetchFromAbhaType>({
        resolver: zodResolver(fetchFromAbhaSchema),
        defaultValues: {
            hiTypes: [...HI_TYPES],
            purpose: 'CAREMGT',
            from: yearAgoISO(),
            to: todayISO(),
            dataEraseAt: yearAheadISO(),
        },
    });
    const {
        register,
        setValue,
        watch,
        handleSubmit,
        formState: { errors, isSubmitting },
    } = fetchfromAbhaForm;

    const hiTypes = watch('hiTypes') ?? [];
    const purpose = watch('purpose');
    const to = watch('to');

    const reqConsent=useRequestConsent();
    const queryClient=useQueryClient();

    const toggleType = (t: (typeof HI_TYPES)[number]) => {
        const next = hiTypes.includes(t) ? hiTypes.filter((x) => x !== t) : [...hiTypes, t];
        setValue('hiTypes', next, { shouldValidate: true });
    };

    const patientName = useMemo(
        () => [patient?.firstName, patient?.lastName].filter(Boolean).join(' '),
        [patient],
    );

    const onSubmit = async (data: FetchFromAbhaType) => {
        if (!patient?.abhaAddress) {
            toast.error('Patient has no ABHA address.');
            return;
        }
        try {
            await reqConsent.mutateAsync({
                abhaAddress: patient.abhaAddress,
                hiTypes: data.hiTypes,
                purposeCode: data.purpose,
                // dates are yyyy-mm-dd → ISO. from = start of day, to = end of day,
                // so records created any time on the 'to' day are inside the window.
                // if 'to' is today, cap at "now" (ABDM rejects a future 'to').
                from: new Date(`${data.from}T00:00:00.000Z`).toISOString(),
                to: (() => {
                    const end = new Date(`${data.to}T23:59:59.999Z`);
                    const now = new Date();
                    return (end > now ? now : end).toISOString();
                })(),
                dataEraseAt: new Date(`${data.dataEraseAt}T23:59:59.999Z`).toISOString(),
            });
            // DB row is now REQUESTED → refresh the row cell so it flips to the pill
            await queryClient.invalidateQueries({ queryKey: ['abdm', 'consent-status', patient.id] });
            toast.success('Consent requested — the patient must approve it in their PHR app.');
            onOpenChange(false);
        } catch (e) {
            toast.error(getApiErrorMessage(e, 'Failed to request consent'));
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <DownloadCloud className="size-4" />
                        Request Records from ABHA
                    </DialogTitle>
                    <DialogDescription>
                        {patientName ? `${patientName} · ${patient?.abhaAddress ?? ''}` : 'Request consent to view this patient’s records.'}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                    {/* HI types */}
                    <div className="space-y-1.5">
                        <Label>Record types</Label>
                        <div className="flex flex-wrap gap-1.5">
                            {HI_TYPES.map((t) => {
                                const on = hiTypes.includes(t);
                                return (
                                    <button
                                        key={t}
                                        type="button"
                                        onClick={() => toggleType(t)}
                                        className={cn(
                                            'rounded-full border px-2.5 py-1 text-xs transition',
                                            on
                                                ? 'border-primary bg-primary/10 text-primary'
                                                : 'border-muted-foreground/30 text-muted-foreground hover:bg-muted/50',
                                        )}
                                    >
                                        {t}
                                    </button>
                                );
                            })}
                        </div>
                        {errors.hiTypes && <p className="text-xs text-destructive">{errors.hiTypes.message}</p>}
                    </div>

                    {/* Purpose */}
                    <div className="space-y-1.5">
                        <Label>Purpose</Label>
                        <Select value={purpose} onValueChange={(v) => v && setValue('purpose', v, { shouldValidate: true })}>
                            <SelectTrigger className="w-full">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {PURPOSES.map((p) => (
                                    <SelectItem key={p.code} value={p.code}>
                                        {p.text}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Date range */}
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="abha-from">From</Label>
                            <Input id="abha-from" type="date" max={to} {...register('from')} />
                            {errors.from && <p className="text-xs text-destructive">{errors.from.message}</p>}
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="abha-to">To</Label>
                            <Input id="abha-to" type="date" max={todayISO()} {...register('to')} />
                            {errors.to && <p className="text-xs text-destructive">{errors.to.message}</p>}
                        </div>
                    </div>

                    {/* Expiry */}
                    <div className="space-y-1.5">
                        <Label htmlFor="abha-expiry">Consent expiry</Label>
                        <Input id="abha-expiry" type="date" min={todayISO()} {...register('dataEraseAt')} />
                        {errors.dataEraseAt
                            ? <p className="text-xs text-destructive">{errors.dataEraseAt.message}</p>
                            : <p className="text-xs text-muted-foreground">After this date ABDM revokes access automatically.</p>}
                    </div>

                    <div className="mt-2 flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                        <Button type="submit" disabled={isSubmitting}>
                            {isSubmitting ? 'Requesting…' : 'Request Consent'}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
