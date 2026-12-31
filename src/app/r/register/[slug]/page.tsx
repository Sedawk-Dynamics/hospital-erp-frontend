'use client';

// Item 025: the page a patient's phone opens from the hospital's QR code. No
// sign-in and no app needed. The patient fills in the hospital's form, confirms
// their mobile number with a code, and gets their UHID. There is no booking here.

import { use, useEffect, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { SelfRegistrationForm, type PublicFormConfig } from '@/components/self-registration/self-registration-form';

export default function SelfRegistrationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [config, setConfig] = useState<PublicFormConfig | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
    fetch(`${apiBase}/self-registration/public/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.message || 'This registration form could not be opened.');
        setConfig(json.data);
      })
      .catch((err: Error) => setError(err.message));
  }, [slug]);

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8">
      <div className="mx-auto max-w-md rounded-2xl bg-white p-6 shadow-lg">
        {!config && !error && (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        )}
        {error && (
          <div className="space-y-3 py-10 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
            <p className="text-sm text-slate-700">{error}</p>
          </div>
        )}
        {config && (
          <>
            <header className="mb-5 text-center">
              {config.logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={config.logoUrl} alt="" className="mx-auto mb-2 h-12 w-auto object-contain" />
              )}
              <h1 className="text-lg font-bold text-slate-900">{config.hospitalName}</h1>
              <p className="text-sm text-slate-600">New patient registration</p>
            </header>
            <SelfRegistrationForm config={config} slug={slug} />
          </>
        )}
      </div>
    </main>
  );
}
