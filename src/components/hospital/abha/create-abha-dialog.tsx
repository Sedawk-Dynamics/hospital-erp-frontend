'use client';

import { useEffect, useState } from 'react';

import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useForm } from 'react-hook-form';
import { createAbhaSchema, createAbhaType } from '@/lib/schema/create-abha-schema';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAbhaAddressSuggestions, useCreateAbhaAddress, useSendAadhaarOtp, useSendMobileOtp, useVerifyMobileOtp, useVerifyAadhaarOtp, type AbdmM1Response } from '@/hooks/use-abdm';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';

interface CreateAbhaDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Called with the ABHA profile (and when consent was given) so the parent
     *  can prefill and persist the consent at registration. */
    onProfile?: (profile: AbdmM1Response, consentAt?: string | null) => void;
}


const termsAndCondition = `Terms and Conditions
I, hereby declare that I am voluntarily sharing my Aadhaar number and demographic information issued by UIDAI, with National Health Authority (NHA) for the sole purpose of creation of ABHA number. I understand that my ABHA number can be used and shared for purposes as may be notified by ABDM from time to time including provision of healthcare services. Further, I am aware that my personal identifiable information (Name, Address, Age, Date of Birth, Gender and Photograph) may be made available to the entities working in the National Digital Health Ecosystem (NDHE) which inter alia includes stakeholders and entities such as healthcare professionals (e.g. doctors), facilities (e.g. hospitals, laboratories) and data fiduciaries (e.g. health programmes), which are registered with or linked to the Ayushman Bharat Digital Mission (ABDM), and various processes there under. I authorize NHA to use my Aadhaar number for performing Aadhaar based authentication with UIDAI as per the provisions of the Aadhaar (Targeted Delivery of Financial and other Subsidies, Benefits and Services) Act, 2016 for the aforesaid purpose. I understand that UIDAI will share my e-KYC details, or response of “Yes” with NHA upon successful authentication. I have been duly informed about the option of using other IDs apart from Aadhaar; however, I consciously choose to use Aadhaar number for the purpose of availing benefits across the NDHE. I am aware that my personal identifiable information excluding Aadhaar number / VID number can be used and shared for purposes as mentioned above. I reserve the right to revoke the given consent at any point of time as per provisions of Aadhaar Act and Regulations.`

export function CreateAbhaDialog({ open, onOpenChange, onProfile }: CreateAbhaDialogProps) {
    const [step, setStep] = useState<'consent' | 'aadhaar' | 'otp' | 'mobile-otp' | 'suggestions'>('consent');
    const [consentAt, setConsentAt] = useState<string | null>(null);
    const [abhaSuggestions, setAbhaSuggestions] = useState<string[]>
        ([])
    const [abhaProfile, setAbhaProfile] = useState<AbdmM1Response | null>(null);
    // Aadhaar-linked mobile from the verify-otp profile; compared with the
    // mobile the desk entered to decide if communication-mobile verify is needed.
    const [aadhaarLinkedMobile, setAadhaarLinkedMobile] = useState<string>('');
    const [selectedAbhaAddress, setselectedAbhaAddress] = useState<AbdmM1Response | null>(null);
    const createAbhaForm = useForm<createAbhaType>({
        resolver: zodResolver(createAbhaSchema),
        defaultValues: { consent: false, aadhaar: '', otp: '' },
    });
    const { register, watch, reset, setValue } = createAbhaForm;
    const [txnId, setTxnId] = useState('');
    const sendAadharToAbdm = useSendAadhaarOtp();
    const sendVerifyOtp = useVerifyAadhaarOtp();
    const fetchSuggestions = useAbhaAddressSuggestions();
    const createAddress = useCreateAbhaAddress();
    const sendMobileOtp = useSendMobileOtp();
    const verifyMobileOtp = useVerifyMobileOtp();
    const [selectedAddress, setSelectedAddress] = useState('');
    const consent = watch('consent');
    const aadhaar = watch('aadhaar');
    const otp = watch('otp');
    const mobile = watch('mobile');

    useEffect(() => {
        if (!open) {
            setStep('consent');
            setConsentAt(null);
            reset({ consent: false, aadhaar: '', otp: '' });
        }
    }, [open, reset]);

    useEffect(() => {
        if (step !== 'suggestions' || !txnId) return;
        (async () => {
            const res = await fetchSuggestions.mutateAsync(txnId);
            const r = res as Record<string, unknown>;
            const list = (Array.isArray(res)
                ? res
                : (r?.abhaAddressList ?? r?.suggestions ?? [])) as string[];
            setAbhaSuggestions(list);
        })();
    }, [step, txnId]);

    const handleSendAadharOtp = async () => {
        try {
            const res = await sendAadharToAbdm.mutateAsync({ aadhaar, consent: true, txnId: "" });
            if (res?.txnId) {
                setTxnId(res.txnId);
                setStep('otp');
                toast.success('OTP sent to the Aadhaar-linked mobile.');
            }
        } catch (e) {
            toast.error(getApiErrorMessage(e, 'Failed to send OTP'));
        }
    };

    const handleVerifyOtp = async () => {
        try {
            const res = await sendVerifyOtp.mutateAsync({
                otp: otp,
                txnId: txnId,
                mobile: mobile,
            });
            if (res) setAbhaProfile(res)
            if (res?.txnId) setTxnId(res.txnId);
            // Aadhaar-linked mobile comes back masked, e.g. "******0903", so compare
            // only the last 4 digits with the mobile the desk entered.
            const linkedMobile = (res as { ABHAProfile?: { mobile?: string } })?.ABHAProfile?.mobile ?? '';
            setAadhaarLinkedMobile(linkedMobile);
            const sameMobile = linkedMobile.slice(-4) === mobile.slice(-4);
            if (!sameMobile) {
                await sendMobileOtp.mutateAsync({ mobile, txnId: res.txnId ?? txnId });
                setValue('otp', '');
                toast.success('Aadhaar verified. OTP sent to your mobile number.');
                setStep('mobile-otp')
            } else {
                toast.success('Aadhaar verified.');
                setStep('suggestions')
            }
        } catch (e) {
            toast.error(getApiErrorMessage(e, 'OTP verification failed'));
        }
    };

    const handleCreateAddress = async () => {
        try {
            const res = await createAddress.mutateAsync({ abhaAddress: selectedAddress, txnId });
            if (res) setselectedAbhaAddress(res);
            // Use res directly (state update above is async). enteredMobile carries the
            // desk-typed number since the profile's mobile is masked.
            onProfile?.({ ...abhaProfile, ...res, enteredMobile: mobile }, consentAt);
            const isNew = (abhaProfile as { isNew?: boolean } | null)?.isNew;
            toast.success(isNew ? 'New ABHA created and linked.' : 'Existing ABHA linked.');
            onOpenChange(false);
        } catch (e) {
            toast.error(getApiErrorMessage(e, 'Failed to create ABHA address'));
        }
    };

    const handleVerifyMobileOtp = async () => {
        try {
            const res = await verifyMobileOtp.mutateAsync({ otp, txnId })
            if (res) {
                toast.success('Mobile verified.');
                setStep('suggestions');
            }
        } catch (e) {
            toast.error(getApiErrorMessage(e, 'Mobile OTP verification failed'));
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md backdrop-blur-sm bg-background/95">
                <DialogHeader>
                    <DialogTitle>Create ABHA</DialogTitle>
                    <DialogDescription>
                        Create a new Ayushman Bharat Health Account using the patient&apos;s Aadhaar.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    {step === 'consent' && (
                        <div className="space-y-3">
                            {/* ABDM requires the full consent text shown verbatim before the
                  Aadhaar number is collected (CRT_ABHA_102). */}
                            <div className="max-h-64 overflow-y-auto rounded-lg border border-outline-variant/40 bg-surface-container/40 p-3 text-xs leading-relaxed text-on-surface-variant whitespace-pre-line">
                                {termsAndCondition}
                            </div>
                            <label className="flex cursor-pointer items-start gap-2.5">
                                <input
                                    {...register('consent')}
                                    type="checkbox"
                                    className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
                                />
                                <span className="text-sm text-on-surface">
                                    I have read and agree to the above terms and conditions.
                                </span>
                            </label>

                            <div className="flex justify-end gap-2 pt-2">
                                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                                    Cancel
                                </Button>
                                <Button
                                    type="button"
                                    disabled={!consent}
                                    onClick={() => {
                                        setConsentAt(new Date().toISOString());
                                        setStep('aadhaar');
                                    }}
                                >
                                    Continue
                                </Button>
                            </div>
                        </div>
                    )}

                    {step === 'aadhaar' && (
                        <>
                            <div className="space-y-1.5">
                                <Label htmlFor="abha-aadhaar">Aadhaar number</Label>
                                <Input
                                    {...register('aadhaar')}
                                    id="abha-aadhaar"
                                    inputMode="numeric"
                                    maxLength={12}
                                    placeholder="12-digit Aadhaar number"
                                    autoComplete="off"
                                />
                                <p className="text-xs text-on-surface-variant">
                                    An OTP will be sent to the mobile number linked with this Aadhaar.
                                </p>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="abha-mobile">Mobile number</Label>
                                <Input
                                    {...register('mobile')}
                                    id="abha-mobile"
                                    inputMode="numeric"
                                    maxLength={10}
                                    placeholder="10-digit mobile number"
                                    autoComplete="off"
                                />
                                <p className="text-xs text-on-surface-variant">
                                    Patient&apos;s contact mobile, used to complete ABHA creation.
                                </p>
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                                    Cancel
                                </Button>
                                <Button
                                    type="button"
                                    disabled={(aadhaar?.length ?? 0) !== 12 || sendAadharToAbdm.isPending}
                                    onClick={handleSendAadharOtp}
                                >
                                    {sendAadharToAbdm.isPending ? 'Sending…' : 'Send OTP'}
                                </Button>
                            </div>
                        </>
                    )}


                    {(step === 'otp' || step === 'mobile-otp') && (
                        <>
                            <div className="space-y-1.5">
                                <Label htmlFor="abha-otp">OTP</Label>
                                <Input
                                    {...register('otp')}
                                    id="abha-otp"
                                    inputMode="numeric"
                                    maxLength={6}
                                    placeholder="6-digit OTP"
                                    autoComplete="one-time-code"
                                />
                                <p className="text-xs text-on-surface-variant">
                                    {step === 'otp'
                                        ? 'Enter the OTP sent to the mobile number linked with this Aadhaar.'
                                        : 'Enter the OTP sent to the mobile number you provided.'}
                                </p>
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                                    Cancel
                                </Button>
                                <Button
                                    type="button"
                                    disabled={(otp?.length ?? 0) !== 6 || sendVerifyOtp.isPending || verifyMobileOtp.isPending}
                                    onClick={step === 'otp' ? handleVerifyOtp : handleVerifyMobileOtp}
                                >
                                    {(sendVerifyOtp.isPending || verifyMobileOtp.isPending) ? 'Verifying…' : 'Verify OTP'}
                                </Button>
                            </div>
                        </>
                    )}

                    {step === 'suggestions' && (
                        <>
                            <div className="space-y-1.5">
                                <Label>Choose an ABHA address</Label>
                                {fetchSuggestions.isPending ? (
                                    <p className="text-sm text-on-surface-variant">Loading suggestions…</p>
                                ) : abhaSuggestions.length === 0 ? (
                                    <p className="text-sm text-on-surface-variant">No suggestions returned.</p>
                                ) : (
                                    <div className="max-h-56 space-y-2 overflow-y-auto">
                                        {abhaSuggestions.map((addr) => (
                                            <label
                                                key={addr}
                                                className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 text-sm ${selectedAddress === addr
                                                    ? 'border-primary bg-primary/5'
                                                    : 'border-outline-variant/40'
                                                    }`}
                                            >
                                                <input
                                                    type="radio"
                                                    name="abha-address"
                                                    className="h-4 w-4 accent-primary"
                                                    checked={selectedAddress === addr}
                                                    onChange={() => setSelectedAddress(addr)}
                                                />
                                                <span>{addr}</span>
                                            </label>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                                    Cancel
                                </Button>
                                <Button
                                    type="button"
                                    disabled={!selectedAddress || createAddress.isPending}
                                    onClick={handleCreateAddress}
                                >
                                    {createAddress.isPending ? 'Saving…' : 'Done'}
                                </Button>
                            </div>
                        </>
                    )}
                </div>
            </DialogContent>
        </Dialog >
    );
}
