'use client';
import { useState } from 'react';
import { Loader2, Mail, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { authApi, extractApiError } from '@/lib/api/client';

export default function ForgotPasswordPage() {
  const [email, setEmail]     = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent]       = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { toast.error('Email invalide'); return; }
    setLoading(true);
    try {
      const res = await authApi.forgotPassword(email.trim());
      setSent(res.message);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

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
          <h2 className="text-lg font-bold text-brand-navy mb-1">Mot de passe oublié</h2>
          {sent ? (
            <>
              <p className="text-slate-600 text-sm mt-4">{sent}</p>
              <p className="text-slate-400 text-xs mt-3">Le lien est valable 1 heure. Rien reçu ? Écrivez à contact@visionrplus.com.</p>
            </>
          ) : (
            <>
              <p className="text-slate-400 text-sm mb-6">
                Indiquez l&apos;email de votre compte : vous recevrez un lien pour choisir un nouveau mot de passe.
              </p>
              <form onSubmit={onSubmit} className="space-y-4">
                <div>
                  <label className="label">Adresse email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="vous@exemple.com"
                    autoComplete="email"
                    className="input"
                    required
                  />
                </div>
                <button type="submit" disabled={loading} className="btn-primary w-full justify-center mt-2">
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                  {loading ? 'Envoi…' : 'Recevoir le lien'}
                </button>
              </form>
            </>
          )}
          <p className="text-center text-sm text-slate-500 mt-6">
            <a href="/auth/login" className="inline-flex items-center gap-1 text-brand-orange font-semibold hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" /> Retour à la connexion
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
