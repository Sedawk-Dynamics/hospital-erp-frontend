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
import { Hash, AtSign, Smartphone, Fingerprint } from 'lucide-react';
import { AbdmM1Response, useGetAbhaProfile, useLoginAbhaNumberAadhaarOtp, useLoginAbhaNumberMobileOtp, useLoginMobileRequestOtp, useLoginMobileSelectAbha, useLoginMobileVerifyOtp, useRequestAbhaAddressAadhaarOtp, useRequestAbhaAddressMobileOtp, useSearchAbhaAddressAuthMethods, useVerifyAbhaNumberAadhaarOtp, useVerifyAbhaNumberMobileOtp, useVerifyAbhaAddressMobileOtp, useVerifyAbhaAddressAadhaarOtp, useFetchAbhaAddressProfile, useRequestAadhaarNumberOtp, useVerifyAadhaarNumberOtp } from '@/hooks/use-abdm';
import { toast } from 'sonner';

interface VerifyAbhaDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void;
    onProfile: (a: AbdmM1Response) => void
}

const METHODS: {
    key: string;
    label: string;
    hint: string;
    icon: React.ComponentType<{ className?: string }>;
    inputLabel: string;
    placeholder: string;
}[] = [
        { key: 'abha-number', label: 'ABHA number', hint: '14-digit ABHA number', icon: Hash, inputLabel: 'ABHA number', placeholder: 'XX-XXXX-XXXX-XXXX' },
        { key: 'abha-address', label: 'ABHA address', hint: 'e.g. name@sbx', icon: AtSign, inputLabel: 'ABHA address', placeholder: 'name@sbx' },
        { key: 'mobile', label: 'Mobile number', hint: 'Registered mobile number', icon: Smartphone, inputLabel: 'Mobile number', placeholder: '10-digit mobile number' },
        { key: 'aadhaar', label: 'Aadhaar number', hint: '12-digit Aadhaar number', icon: Fingerprint, inputLabel: 'Aadhaar number', placeholder: '12-digit Aadhaar number' },
    ];

export function VerifyAbhaDialog({ open, onOpenChange, onProfile }: VerifyAbhaDialogProps) {
    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const [input, setInput] = useState('');
    const [txnId, setTxnId] = useState<string>("");
    const [otp, setOtp] = useState<boolean>(false);
    const [otpValue, setOtpValue] = useState('');
    const [otpMethod, setOtpMethod] = useState<'mobile' | 'aadhaar'>('mobile');
    const [suggestions, setSuggestions] = useState<boolean>(false);
    const [selectAbhaaddress, setSelectedAbhaaddress] = useState<string>("");
    const [accounts, setAccounts] = useState<AbdmM1Response['accounts']>([]);
    const [token, setToken] = useState<string>("")
    const [authMethods, setAuthMethods] = useState<string[]>([]);

    const mobileOtp = useLoginMobileRequestOtp();
    const abhaAadharOtp = useLoginAbhaNumberAadhaarOtp();
    const abhaMobileOtp = useLoginAbhaNumberMobileOtp();
    const mobileVerify = useLoginMobileVerifyOtp();
    const selectAbha = useLoginMobileSelectAbha();
    const fetchProfile = useGetAbhaProfile();
    const abhaMobileVerify = useVerifyAbhaNumberMobileOtp()
    const abhaAadharVerify = useVerifyAbhaNumberAadhaarOtp()
    const abhaAddressAuthMethods = useSearchAbhaAddressAuthMethods();
    const abhaAddressMobileOtp = useRequestAbhaAddressMobileOtp();
    const abhaAddressAadharOtp = useRequestAbhaAddressAadhaarOtp();
    const abhaAddressMobileVerify = useVerifyAbhaAddressMobileOtp();
    const abhaAddressAadharVerify = useVerifyAbhaAddressAadhaarOtp();
    const fetchAbhaAddressProfile = useFetchAbhaAddressProfile();
    const aadharNumberOtp = useRequestAadhaarNumberOtp();
    const aadharNumberVerify = useVerifyAadhaarNumberOtp();

    const active = METHODS.find((m) => m.key === selectedKey) ?? null;

    const resetState = () => {
        setSelectedKey(null);
        setInput('');
        setTxnId('');
        setOtp(false);
        setOtpValue('');
        setOtpMethod('mobile');
        setSuggestions(false);
        setSelectedAbhaaddress('');
        setAccounts([]);
        setToken('');
    };

    // Start every fresh open from a clean slate (parent may reopen without an explicit close).
    useEffect(() => {
        if (open) resetState();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const handleLoginMethod = (key: string) => {
        setSelectedKey(key);
        setInput('');
    };

    const close = (o: boolean) => {
        if (!o) {
            resetState();
        }
        onOpenChange(o);
    };

    const handleOtp = async () => {
        try {
            if (selectedKey === 'abha-address') {
                const res = await abhaAddressAuthMethods.mutateAsync({ abhaAddress: input });
                const methods = Array.isArray(res.authMethods)
                    ? res.authMethods.filter((m): m is string => typeof m === 'string')
                    : [];
                setAuthMethods(methods);
                if (methods.length === 1) {
                    const only = methods[0];
                    const otpRes = only === 'MOBILE_OTP'
                        ? await abhaAddressMobileOtp.mutateAsync({ abhaAddress: input })
                        : await abhaAddressAadharOtp.mutateAsync({ abhaAddress: input });
                    setOtpMethod(only === 'MOBILE_OTP' ? 'mobile' : 'aadhaar');
                    setTxnId(otpRes?.txnId ?? '');
                    setOtp(true);
                    toast.success('OTP sent successfully');
                }
                return;
            }

            const res =
                selectedKey === 'mobile' ? await mobileOtp.mutateAsync({ phone: input })
                    : selectedKey === 'abha-number' ? (otpMethod === 'mobile' ? await abhaMobileOtp.mutateAsync({ abhaNumber: input }) : await abhaAadharOtp.mutateAsync({ abhaNumber: input }))
                        : selectedKey === 'aadhar' ? await aadharNumberOtp.mutateAsync({ aadharNumber: input })
                            : null;
            if (!res) return;
            setTxnId(res?.txnId ?? '');
            setOtp(true);
            toast.success('OTP sent successfully');
        } catch {
            toast.error('Failed to send OTP');
        }
    }

    const handleVerification = async () => {
        try {
            if (selectedKey === 'mobile') {
                const res = await mobileVerify.mutateAsync({ otp: otpValue, txnId });
                setAccounts(res.accounts);
                setToken(typeof res.token === 'string' ? res.token : '');
                setSuggestions(true);
                toast.success('OTP verified successfully');
                return;
            }
            const res =
                selectedKey === 'abha-number' ? (otpMethod === 'mobile' ? await abhaMobileVerify.mutateAsync({ otp: otpValue, txnId }) : await abhaAadharVerify.mutateAsync({ otp: otpValue, txnId }))
                    : selectedKey === 'abha-address' ? (otpMethod === 'mobile' ? await abhaAddressMobileVerify.mutateAsync({ otp: otpValue, txnId }) : await abhaAddressAadharVerify.mutateAsync({ otp: otpValue, txnId }))
                        : selectedKey === 'aadhar' ? await aadharNumberVerify.mutateAsync({ otp: otpValue, txnId })
                            : null;
            if (!res?.token) return;

            const profile = selectedKey === 'abha-address'
                ? await fetchAbhaAddressProfile.mutateAsync({ xToken: res.token as string })
                : await fetchProfile.mutateAsync({ xToken: res.token as string });
            onProfile(profile);
            toast.success('ABHA verified successfully');
        } catch (error) {
            toast.error('Failed to verify OTP');
        }
    }

    const handleCompleteVerify = async () => {
        try {
            const list = Array.isArray(accounts) ? accounts : [];
            const acc = list.find(a => a.preferredAbhaAddress === selectAbhaaddress);
            if (!acc?.ABHANumber) { toast.error('Select an ABHA account'); return; }
            const res = await selectAbha.mutateAsync({
                abhaNumber: acc.ABHANumber,
                abhaAddress: acc.preferredAbhaAddress ?? '',
                txnId,
                tToken: token,       // the T-token saved from verify
            });
            if (res?.token) {
                const profile = await fetchProfile.mutateAsync({ xToken: res.token as string });
                onProfile(profile);
                toast.success('ABHA linked successfully');
            }
        } catch (error) {
            toast.error('Failed to proceed');
        }
    }


    const handleAbhaAddressRequestOtp = async () => {
        try {
            const otpRes = otpMethod === 'mobile'
                ? await abhaAddressMobileOtp.mutateAsync({ abhaAddress: input })
                : await abhaAddressAadharOtp.mutateAsync({ abhaAddress: input });
            setTxnId(otpRes?.txnId ?? '');
            setOtp(true);
            toast.success('OTP sent successfully');
        }
        catch (error) {
            toast.error('Failed to send OTP')
        }
    }


    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Verify existing ABHA</DialogTitle>
                    <DialogDescription>
                        {active ? active.label : 'Choose how to verify the patient\u2019s existing ABHA.'}
                    </DialogDescription>
                </DialogHeader>

                {!active ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                        {METHODS.map((m) => (
                            <button
                                key={m.key}
                                type="button"
                                onClick={() => handleLoginMethod(m.key)}
                                className="flex flex-col items-start gap-2 rounded-lg border border-border bg-surface p-4 text-left transition hover:border-primary hover:bg-primary/5"
                            >
                                <div className="flex items-center justify-center gap-4">
                                    <span className="inline-flex size-9 items-center justify-center rounded-full bg-primary/10 text-primary">
                                        <m.icon className="size-5" />
                                    </span>
                                    <div className="flex flex-col justify-center">
                                        <span className="font-medium">{m.label}</span>
                                        <span className="text-xs text-on-surface-variant">{m.hint}</span>
                                    </div>
                                </div>
                            </button>
                        ))}
                    </div>
                ) : (
                    <div className="space-y-4">
                        {suggestions ? (
                            <>
                                <div className="space-y-2">
                                    <Label>Select the ABHA account to link</Label>
                                    {Array.isArray(accounts) && accounts.map((a) => (
                                        <button
                                            key={a.ABHANumber ?? a.preferredAbhaAddress}
                                            type="button"
                                            onClick={() => setSelectedAbhaaddress(a.preferredAbhaAddress ?? '')}
                                            className={`flex w-full flex-col items-start rounded-lg border p-3 text-left transition ${selectAbhaaddress === a.preferredAbhaAddress ? 'border-primary bg-primary/5' : 'border-border hover:border-primary'}`}
                                        >
                                            <span className="text-sm font-medium">{a.preferredAbhaAddress}</span>
                                            {a.name && <span className="text-xs text-on-surface-variant">{a.name}</span>}
                                        </button>
                                    ))}
                                </div>

                                <div className='grid grid-cols-2 gap-4'>
                                    <Button type="button" variant='outline' className="w-full" onClick={() => { setSuggestions(false); setAccounts([]); setSelectedAbhaaddress(''); setToken(''); }}>
                                        Back
                                    </Button>
                                    <Button type="button" className="w-full" disabled={!selectAbhaaddress} onClick={handleCompleteVerify}>
                                        Proceed
                                    </Button>
                                </div>
                            </>
                        ) : !otp ? (
                            <>
                                <div className="space-y-2">
                                    <Label htmlFor="abha-identifier">{active.inputLabel}</Label>
                                    <Input
                                        id="abha-identifier"
                                        value={input}
                                        onChange={(e) => setInput(e.target.value)}
                                        placeholder={active.placeholder}
                                    />
                                </div>

                                {selectedKey === 'abha-number' && (
                                    <div className="space-y-2">
                                        <Label>Send OTP via</Label>
                                        <div className="grid grid-cols-2 gap-3">
                                            <button
                                                type="button"
                                                onClick={() => setOtpMethod('mobile')}
                                                className={`flex items-center gap-2 rounded-lg border p-3 text-left text-sm transition ${otpMethod === 'mobile' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary'}`}
                                            >
                                                <Smartphone className="size-4 text-primary" />
                                                Mobile OTP
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setOtpMethod('aadhaar')}
                                                className={`flex items-center gap-2 rounded-lg border p-3 text-left text-sm transition ${otpMethod === 'aadhaar' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary'}`}
                                            >
                                                <Fingerprint className="size-4 text-primary" />
                                                Aadhaar OTP
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {selectedKey === 'abha-address' && authMethods.length > 1 && (
                                    <div className="space-y-2">
                                        <Label>Send OTP via</Label>
                                        <div className="grid grid-cols-2 gap-3">
                                            {authMethods.includes('MOBILE_OTP') && (
                                                <button
                                                    type="button"
                                                    onClick={() => setOtpMethod('mobile')}
                                                    className={`flex items-center gap-2 rounded-lg border p-3 text-left text-sm transition ${otpMethod === 'mobile' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary'}`}
                                                >
                                                    <Smartphone className="size-4 text-primary" />
                                                    Mobile OTP
                                                </button>
                                            )}
                                            {authMethods.includes('AADHAAR_OTP') && (
                                                <button
                                                    type="button"
                                                    onClick={() => setOtpMethod('aadhaar')}
                                                    className={`flex items-center gap-2 rounded-lg border p-3 text-left text-sm transition ${otpMethod === 'aadhaar' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary'}`}
                                                >
                                                    <Fingerprint className="size-4 text-primary" />
                                                    Aadhaar OTP
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )}

                                <div className='grid grid-cols-2 gap-4'>
                                    <Button type="button" variant='outline' className="w-full" onClick={() => { setSelectedKey(null); setInput(''); setTxnId(''); setOtp(false); setOtpMethod('mobile'); }}>
                                        Back
                                    </Button>

                                    <Button type="button" className="w-full" disabled={!input.trim() && (mobileOtp.isPending || abhaAadharOtp.isPending || abhaMobileOtp.isPending || abhaAddressAuthMethods.isPending || abhaAddressMobileOtp.isPending || abhaAddressAadharOtp.isPending)} onClick={selectedKey === 'abha-address' && authMethods.length > 1 ? handleAbhaAddressRequestOtp : handleOtp} >
                                        {selectedKey === 'abha-address'
                                            ? ((abhaAddressAuthMethods.isPending || abhaAddressMobileOtp.isPending || abhaAddressAadharOtp.isPending) ? "Processing..." : "Continue")
                                            : ((mobileOtp.isPending || abhaAadharOtp.isPending || abhaMobileOtp.isPending) ? "Sending..." : "Send OTP")}
                                    </Button>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="space-y-2">
                                    <Label htmlFor="abha-otp">Enter OTP</Label>
                                    <Input
                                        id="abha-otp"
                                        value={otpValue}
                                        onChange={(e) => setOtpValue(e.target.value)}
                                        placeholder="6-digit OTP"
                                        inputMode="numeric"
                                        maxLength={6}
                                    />
                                </div>

                                <div className='grid grid-cols-2 gap-4'>
                                    <Button type="button" variant='outline' className="w-full" onClick={() => { setOtp(false); setOtpValue(''); setTxnId(''); }}>
                                        Back
                                    </Button>

                                    <Button type="button" className="w-full" disabled={otpValue.length !== 6 || mobileVerify.isPending || abhaMobileVerify.isPending || abhaAadharVerify.isPending || fetchProfile.isPending} onClick={handleVerification}>
                                        {(mobileVerify.isPending || abhaMobileVerify.isPending || abhaAadharVerify.isPending || fetchProfile.isPending) ? "Verifying...." : "Verify"}
                                    </Button>
                                </div>
                            </>
                        )}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
