'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { authApi, extractApiError } from '@/lib/api/client';

function VerifyEmail() {
  const token = useSearchParams().get('token') ?? '';
  const [state, setState] = useState<{ status: 'loading' | 'ok' | 'error'; message: string }>(
    token
      ? { status: 'loading', message: 'Confirmation en cours…' }
      : { status: 'error', message: 'Ce lien est incomplet. Ouvrez-le directement depuis l\'email de bienvenue.' },
  );

  useEffect(() => {
    if (!token) return;
    let active = true;
    authApi.verifyEmail(token)
      .then((res) => active && setState({ status: 'ok', message: res.message }))
      .catch((err) => active && setState({ status: 'error', message: extractApiError(err) }));
    return () => { active = false; };
  }, [token]);

  return (
    <>
      <div role="status" className="flex items-start gap-3 mt-4 text-sm text-slate-600">
        {state.status === 'loading' && <Loader2 className="w-5 h-5 shrink-0 animate-spin" />}
        {state.status === 'ok'      && <CheckCircle2 className="w-5 h-5 shrink-0 text-green-600" />}
        {state.status === 'error'   && <AlertCircle className="w-5 h-5 shrink-0 text-brand-orange" />}
        <p>{state.message}</p>
      </div>
      {state.status !== 'loading' && (
        <a href="/dashboard" className="btn-primary w-full justify-center mt-6">Ouvrir Vision R+</a>
      )}
    </>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="min-h-screen bg-surface-secondary flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-brand-navy rounded-2xl mb-4 shadow-card">
            <span className="text-2xl font-black text-white tracking-tighter">R+</span>
          </div>
          <h1 className="text-2xl font-bold text-brand-navy">Vision R+</h1>
        </div>
        <div className="card p-8">
          <h2 className="text-lg font-bold text-brand-navy mb-1">Confirmation de votre adresse</h2>
          <Suspense fallback={<Loader2 className="w-4 h-4 animate-spin mt-6" />}>
            <VerifyEmail />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
