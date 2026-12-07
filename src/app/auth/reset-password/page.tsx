'use client';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Loader2, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { authApi, extractApiError } from '@/lib/api/client';

function ResetPasswordForm() {
  const router = useRouter();
  const token  = useSearchParams().get('token') ?? '';
  const [pwd, setPwd]         = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow]       = useState(false);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwd.length < 8)   { toast.error('Mot de passe : 8 caractères minimum'); return; }
    if (pwd !== confirm)  { toast.error('Les deux mots de passe ne correspondent pas'); return; }
    setLoading(true);
    try {
      const res = await authApi.resetPassword(token, pwd);
      toast.success(res.message);
      router.push('/auth/login');
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <p className="text-slate-600 text-sm mt-4">
        Ce lien est incomplet. Demandez-en un nouveau depuis{' '}
        <a href="/auth/forgot-password" className="text-brand-orange font-semibold hover:underline">Mot de passe oublié</a>.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 mt-6">
      <div>
        <label className="label">Nouveau mot de passe</label>
        <div className="relative">
          <input
            type={show ? 'text' : 'password'}
            value={pwd}
            onChange={(e) => setPwd(e.target.value)}
            placeholder="8 caractères minimum"
            autoComplete="new-password"
            className="input pr-10"
          />
          <button type="button" onClick={() => setShow((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>
      <div>
        <label className="label">Confirmer le mot de passe</label>
        <input
          type={show ? 'text' : 'password'}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
          className="input"
        />
      </div>
      <button type="submit" disabled={loading} className="btn-primary w-full justify-center mt-2">
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
        {loading ? 'Enregistrement…' : 'Enregistrer le nouveau mot de passe'}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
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
          <h2 className="text-lg font-bold text-brand-navy mb-1">Nouveau mot de passe</h2>
          <Suspense fallback={<Loader2 className="w-4 h-4 animate-spin mt-6" />}>
            <ResetPasswordForm />
          </Suspense>
          <p className="text-center text-sm text-slate-500 mt-6">
            <a href="/auth/login" className="text-brand-orange font-semibold hover:underline">Retour à la connexion</a>
          </p>
        </div>
      </div>
    </div>
  );
}
