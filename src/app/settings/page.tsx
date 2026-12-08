'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useForm }  from 'react-hook-form';
import { Save, Loader2, Globe2, Bell, Shield, User, Lock, UserX, AlertTriangle, Download, Users, Mail, Trash2, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import Header  from '@/components/layout/Header';
import { Card, CardHeader, Badge } from '@/components/ui';
import { companiesApi, authApi, journalApi, analyticsApi, membersApi, extractApiError } from '@/lib/api/client';
import type { CompanyMemberRow, PendingInvitation, MemberRole } from '@/lib/api/client';
import { useCompanyStore, useAuthStore }  from '@/lib/store';
import { cn, SYSTEM_LABELS, PLAN_LABELS } from '@/lib/utils';
import type { AccountingSystem, Currency } from '@/types';

const SECTIONS = [
  { id: 'company',  label: 'Entreprise active',   icon: Globe2 },
  { id: 'team',     label: 'Collaborateurs',      icon: Users },
  { id: 'invitations', label: 'Invitations reçues', icon: Mail },
  { id: 'profile',  label: 'Profil utilisateur',  icon: User },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Sécurité',            icon: Shield },
  { id: 'account',  label: 'Compte et données',   icon: UserX },
];

const CURRENCIES: { value: Currency; label: string }[] = [
  { value: 'EUR', label: '€ Euro' },
  { value: 'XAF', label: 'XAF Franc CFA BEAC' },
  { value: 'XOF', label: 'XOF Franc CFA BCEAO' },
  { value: 'USD', label: '$ Dollar US' },
  { value: 'GBP', label: '£ Livre Sterling' },
];

export default function SettingsPage() {
  return <Suspense fallback={null}><SettingsContent /></Suspense>;
}

function SettingsContent() {
  const params = useSearchParams();
  const initialTab = params.get('tab');
  const [activeSection, setActiveSection] = useState(
    initialTab && SECTIONS.some((s) => s.id === initialTab) ? initialTab : 'company');
  const { activeCompany, setActiveCompany } = useCompanyStore();
  const { user }                            = useAuthStore();

  return (
    <div className="flex-1 min-w-0 flex flex-col">
        <Header title="Paramètres" subtitle="Configuration de Vision R+" />
        <div className="flex-1 p-6">
          <div className="flex gap-6 max-w-5xl">

            {/* ── Nav sections ──────────────────────── */}
            <div className="w-52 flex-shrink-0">
              <nav className="space-y-1">
                {SECTIONS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    onClick={() => setActiveSection(id)}
                    className={cn(
                      'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all',
                      activeSection === id
                        ? 'bg-brand-navy text-white shadow-sm'
                        : 'text-slate-500 hover:bg-surface-tertiary hover:text-brand-navy',
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    {label}
                  </button>
                ))}
              </nav>
            </div>

            {/* ── Contenu section ───────────────────── */}
            <div className="flex-1 min-w-0 animate-fade-in">
              {activeSection === 'company'  && <CompanySettings company={activeCompany} onUpdate={setActiveCompany} />}
              {activeSection === 'team'     && <TeamSettings company={activeCompany} />}
              {activeSection === 'invitations' && <InvitationsInbox />}
              {activeSection === 'profile'  && <ProfileSettings user={user} />}
              {activeSection === 'notifications' && <NotificationsSettings />}
              {activeSection === 'security' && <SecuritySettings />}
              {activeSection === 'account'  && <AccountClosure />}
            </div>
          </div>
        </div>
      </div>
  );
}

// ── Section : Entreprise active ───────────────────────────────
function CompanySettings({ company, onUpdate }: { company: any; onUpdate: (c: any) => void }) {
  const [saving, setSaving] = useState(false);
  const { user }            = useAuthStore();
  const isOwner             = !!user && !!company && company.owner_id === user.id;

  const { register, handleSubmit, watch, setValue } = useForm({
    defaultValues: {
      name:              company?.name ?? '',
      accounting_system: company?.accounting_system ?? 'pcg_france',
      currency:          company?.currency ?? 'EUR',
      legal_form:        company?.legal_form ?? '',
      country:           company?.country ?? '',
      email:             company?.email ?? '',
      phone:             company?.phone ?? '',
    },
  });

  const currentSystem = watch('accounting_system');

  const onSubmit = async (data: any) => {
    if (!company) return;
    setSaving(true);
    try {
      const updated = await companiesApi.update(company.id, data);
      onUpdate(updated);
      toast.success('Paramètres enregistrés');
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  if (!company) {
    return (
      <Card className="p-6">
        <p className="text-slate-400 text-sm">
          Aucune entreprise sélectionnée. Créez-en une depuis la page Entreprises.
        </p>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {!isOwner && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-sm">
          <Shield className="w-4 h-4 flex-shrink-0" />
          Seul le propriétaire de cette entreprise peut modifier ces paramètres.
        </div>
      )}
      <Card className="p-6">
        <CardHeader title="Identité de l'entreprise" />
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Nom de l'entreprise</label>
              <input {...register('name')} className="input" />
            </div>
            <div>
              <label className="label">Forme juridique</label>
              <input {...register('legal_form')} placeholder="SAS, SARL…" className="input" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Email</label>
              <input {...register('email')} type="email" className="input" />
            </div>
            <div>
              <label className="label">Téléphone</label>
              <input {...register('phone')} type="tel" className="input" />
            </div>
          </div>
          <div>
            <label className="label">Pays</label>
            <input {...register('country')} className="input" />
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <CardHeader
          title="Système comptable"
          subtitle="Détermine le plan de comptes utilisé"
        />
        <div className="grid grid-cols-2 gap-3 mb-4">
          {(['pcg_france', 'ohada'] as AccountingSystem[]).map((sys) => (
            <button
              key={sys}
              type="button"
              onClick={() => setValue('accounting_system', sys)}
              className={cn(
                'p-4 rounded-xl border text-left transition-all',
                currentSystem === sys
                  ? 'border-brand-orange bg-brand-orange/5'
                  : 'border-slate-200 hover:border-slate-300',
              )}
            >
              <p className="text-sm font-bold text-brand-navy mb-0.5">
                {SYSTEM_LABELS[sys]}
              </p>
              <p className="text-xs text-slate-400">
                {sys === 'pcg_france'
                  ? 'Plan Comptable Général — France'
                  : 'SYSCOHADA révisé — Afrique subsaharienne'}
              </p>
            </button>
          ))}
        </div>
        <div>
          <label className="label">Devise</label>
          <select {...register('currency')} className="input">
            {CURRENCIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>
      </Card>

      <div className="flex justify-end">
        <button type="submit" disabled={saving || !isOwner} className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : isOwner ? <Save className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
          {saving ? 'Enregistrement…' : isOwner ? 'Sauvegarder' : 'Lecture seule'}
        </button>
      </div>
    </form>
  );
}

// ── Section : Profil ──────────────────────────────────────────
function ProfileSettings({ user }: { user: any }) {
  return (
    <Card className="p-6">
      <CardHeader title="Profil utilisateur" />
      <div className="flex items-center gap-4 mb-6 pb-6 border-b border-slate-100">
        <div className="w-14 h-14 bg-brand-navy rounded-2xl flex items-center justify-center
                        text-white font-black text-lg">
          {user?.first_name?.[0]}{user?.last_name?.[0]}
        </div>
        <div>
          <p className="font-bold text-brand-navy">{user?.first_name} {user?.last_name}</p>
          <p className="text-sm text-slate-400">{user?.email}</p>
          <div className="flex items-center gap-2 mt-1">
            <Badge variant={user?.plan === 'cabinet' ? 'blue' : user?.plan === 'pro' ? 'green' : 'default'}>
              Plan {(PLAN_LABELS as Record<string, string>)[user?.plan ?? 'free'] ?? ''}
            </Badge>
          </div>
        </div>
      </div>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Prénom</label>
            <input defaultValue={user?.first_name} className="input" readOnly />
          </div>
          <div>
            <label className="label">Nom</label>
            <input defaultValue={user?.last_name} className="input" readOnly />
          </div>
        </div>
        <div>
          <label className="label">Email</label>
          <input defaultValue={user?.email} type="email" className="input" readOnly />
        </div>
        <p className="text-xs text-slate-400">
          Pour modifier votre profil, contactez le support Vision R+.
        </p>
      </div>
    </Card>
  );
}

// ── Section : Notifications ───────────────────────────────────
const NOTIF_KEY = 'visionrplus_notif_prefs';
function NotificationsSettings() {
  const [prefs, setPrefs] = useState(() => {
    if (typeof window === 'undefined') return { tresorerie: true, ecritures: true, rapports: false, alertes: true };
    try {
      const stored = localStorage.getItem(NOTIF_KEY);
      return stored ? JSON.parse(stored) : { tresorerie: true, ecritures: true, rapports: false, alertes: true };
    } catch { return { tresorerie: true, ecritures: true, rapports: false, alertes: true }; }
  });

  return (
    <Card className="p-6">
      <CardHeader title="Notifications" subtitle="Gérez vos alertes automatiques" />
      <div className="space-y-4">
        {[
          { key: 'tresorerie', label: 'Alerte trésorerie négative', desc: 'Notifier quand le solde passe en négatif' },
          { key: 'ecritures',  label: 'Rappel écritures en brouillon', desc: 'Écritures non validées depuis plus de 7 jours' },
          { key: 'rapports',   label: 'Rapport mensuel automatique', desc: 'Synthèse financière le 1er de chaque mois' },
          { key: 'alertes',    label: 'Anomalies comptables', desc: 'Charges inhabituelles, écart de bilan…' },
        ].map(({ key, label, desc }) => (
          <div key={key} className="flex items-center justify-between py-3 border-b border-slate-100 last:border-0">
            <div>
              <p className="text-sm font-medium text-brand-navy">{label}</p>
              <p className="text-xs text-slate-400">{desc}</p>
            </div>
            <button
              onClick={() => setPrefs((p: typeof prefs) => {
                const next = { ...p, [key]: !p[key as keyof typeof p] };
                localStorage.setItem(NOTIF_KEY, JSON.stringify(next));
                return next;
              })}
              className={cn(
                'w-11 h-6 rounded-full transition-all duration-200 relative flex-shrink-0',
                prefs[key as keyof typeof prefs]
                  ? 'bg-brand-orange'
                  : 'bg-slate-200',
              )}
            >
              <span className={cn(
                'absolute top-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-all duration-200',
                prefs[key as keyof typeof prefs] ? 'left-[22px]' : 'left-0.5',
              )} />
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ── Section : Sécurité ────────────────────────────────────────
function SecuritySettings() {
  const [current, setCurrent]     = useState('');
  const [next, setNext]           = useState('');
  const [confirm, setConfirm]     = useState('');
  const [saving, setSaving]       = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== confirm) { toast.error('Les mots de passe ne correspondent pas'); return; }
    if (next.length < 8)  { toast.error('Le mot de passe doit comporter au moins 8 caractères'); return; }
    setSaving(true);
    try {
      const { authApi } = await import('@/lib/api/client');
      await authApi.changePassword(current, next);
      toast.success('Mot de passe mis à jour');
      setCurrent(''); setNext(''); setConfirm('');
    } catch (err) {
      const { extractApiError } = await import('@/lib/api/client');
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-6">
      <CardHeader title="Sécurité" />
      <div className="space-y-4">
        <form onSubmit={handleChangePassword}
              className="p-4 bg-surface-secondary rounded-xl border border-slate-100">
          <p className="text-sm font-semibold text-brand-navy mb-1">Changer de mot de passe</p>
          <p className="text-xs text-slate-400 mb-3">
            Utilisez un mot de passe fort d'au moins 8 caractères.
          </p>
          <div className="space-y-2">
            <input
              type="password" placeholder="Mot de passe actuel"
              className="input text-sm" value={current}
              onChange={e => setCurrent(e.target.value)} required
            />
            <input
              type="password" placeholder="Nouveau mot de passe"
              className="input text-sm" value={next}
              onChange={e => setNext(e.target.value)} required
            />
            <input
              type="password" placeholder="Confirmer le nouveau mot de passe"
              className="input text-sm" value={confirm}
              onChange={e => setConfirm(e.target.value)} required
            />
          </div>
          <button type="submit" disabled={saving} className="btn-primary mt-3 text-xs disabled:opacity-60">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? 'Mise à jour…' : 'Mettre à jour'}
          </button>
        </form>

        <div className="p-4 bg-surface-secondary rounded-xl border border-slate-100">
          <p className="text-sm font-semibold text-brand-navy mb-1">Sessions actives</p>
          <p className="text-xs text-slate-400">Vous êtes connecté sur 1 appareil.</p>
        </div>
      </div>
    </Card>
  );
}

// ── Section : Compte et données (export + fermeture) ──────────
//  Conforme aux CGU art. 8 : fermeture immédiate, données conservées
//  90 jours (réactivation / export sur demande), puis suppression.
function AccountClosure() {
  const { activeCompany, activeFiscalYear } = useCompanyStore();
  const { logout } = useAuthStore();
  const [password, setPassword]   = useState('');
  const [confirm, setConfirm]     = useState('');
  const [closing, setClosing]     = useState(false);
  const [exporting, setExporting] = useState<'' | 'csv' | 'fec' | 'all'>('');

  const download = async (kind: 'csv' | 'fec' | 'all') => {
    if (!activeCompany) { toast.error('Sélectionnez une entreprise'); return; }
    if (kind !== 'all' && !activeFiscalYear) { toast.error('Sélectionnez un exercice'); return; }
    setExporting(kind);
    try {
      const blob = kind === 'all'
        ? await companiesApi.exportAll(activeCompany.id)
        : kind === 'csv'
          ? await journalApi.exportCsv(activeCompany.id, activeFiscalYear!.id)
          : await analyticsApi.exportFec(activeCompany.id, activeFiscalYear!.id);
      const url = URL.createObjectURL(blob as Blob);
      const a = document.createElement('a');
      a.href = url;
      const base = activeCompany.name.replace(/[^\w-]+/g, '_');
      a.download = kind === 'all'
        ? `${base}_toutes_donnees_${new Date().toISOString().slice(0, 10)}.xlsx`
        : `${base}_${activeFiscalYear!.label.replace(/\s+/g, '_')}.${kind === 'csv' ? 'csv' : 'txt'}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(extractApiError(e));
    } finally {
      setExporting('');
    }
  };

  const close = async () => {
    setClosing(true);
    try {
      const r = await authApi.closeAccount(password, confirm);
      const d = new Date(r.deletion_on).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
      toast.success(`Compte fermé. Vos données seront supprimées le ${d}. Un email de confirmation vous a été envoyé.`, { duration: 8000 });
      setTimeout(logout, 2500);
    } catch (e) {
      toast.error(extractApiError(e));
      setClosing(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Exporter mes données" subtitle="Avant de partir, gardez une copie de votre comptabilité" />
        <div className="p-5 space-y-3">
          <p className="text-sm text-slate-500">
            Vos données vous appartiennent. L&apos;export complet réunit, pour {activeCompany?.name ?? 'l\'entreprise sélectionnée'}, tous les exercices
            dans un seul fichier Excel : écritures, plan comptable, tiers, immobilisations, amortissements, banque et budgets.
            Répétez pour chaque entreprise. Vous restez tenu de conserver vos pièces comptables 10 ans.
          </p>
          <button onClick={() => download('all')} disabled={!!exporting} className="btn-primary">
            {exporting === 'all' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Toutes les données du dossier (Excel)
          </button>
          <p className="text-xs text-slate-400 pt-1">
            Exercice sélectionné seulement ({activeFiscalYear?.label ?? 'aucun exercice'}) :
          </p>
          <div className="flex flex-wrap gap-3">
            <button onClick={() => download('csv')} disabled={!!exporting} className="btn-secondary">
              {exporting === 'csv' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Écritures (CSV / Excel)
            </button>
            <button onClick={() => download('fec')} disabled={!!exporting} className="btn-secondary">
              {exporting === 'fec' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Fichier des écritures comptables (FEC)
            </button>
          </div>
        </div>
      </Card>

      <Card className="border-red-200">
        <CardHeader title="Supprimer mon compte" subtitle="Fermeture du compte Vision R+" />
        <div className="p-5 space-y-4">
          <div className="flex gap-3 bg-red-50 border border-red-100 rounded-xl p-4 text-sm text-red-900">
            <AlertTriangle className="w-5 h-5 shrink-0 text-red-500" />
            <ul className="space-y-1.5 list-disc pl-4">
              <li>Votre accès est <b>bloqué immédiatement</b> et votre abonnement est <b>arrêté</b> (aucun prélèvement futur, pas de remboursement de la période en cours).</li>
              <li>Vos données sont <b>conservées 90 jours</b> : pendant ce délai, écrivez à contact@visionrplus.com pour réactiver le compte ou recevoir vos données.</li>
              <li>Après 90 jours, <b>vos entreprises et leurs données sont définitivement supprimées</b> et votre compte est anonymisé. Cette étape est irréversible.</li>
              <li>Les écritures saisies dans les entreprises <b>d&apos;autres titulaires</b> (si vous y étiez invité) leur restent, sans vos informations personnelles.</li>
            </ul>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label" htmlFor="close-pwd">Mot de passe</label>
              <input id="close-pwd" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </div>
            <div>
              <label className="label" htmlFor="close-confirm">Tapez SUPPRIMER pour confirmer</label>
              <input id="close-confirm" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="SUPPRIMER" />
            </div>
          </div>
          <button
            onClick={close}
            disabled={closing || !password || confirm.trim().toUpperCase() !== 'SUPPRIMER'}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 text-white font-medium text-sm hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {closing ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserX className="w-4 h-4" />} Fermer définitivement mon compte
          </button>
        </div>
      </Card>
    </div>
  );
}

// ── Section : Collaborateurs du dossier ───────────────────────
const ROLE_OPTIONS: { value: MemberRole; label: string; desc: string }[] = [
  { value: 'comptable', label: 'Comptable',     desc: 'Saisie, imports, états et déclarations' },
  { value: 'lecture',   label: 'Lecture seule', desc: 'Consulter et exporter, sans rien modifier' },
  { value: 'admin',     label: 'Administrateur', desc: 'Tout, y compris inviter d\'autres personnes' },
];
const roleLabel = (r: string) => ROLE_OPTIONS.find((o) => o.value === r)?.label ?? r;

function TeamSettings({ company }: { company: any }) {
  const [data, setData]       = useState<{ owner: any; members: CompanyMemberRow[] } | null>(null);
  const [error, setError]     = useState<string | null>(null);
  const [email, setEmail]     = useState('');
  const [role, setRole]       = useState<MemberRole>('comptable');
  const [sending, setSending] = useState(false);

  const load = useCallback(() => {
    if (!company?.id) return;
    setError(null);
    membersApi.list(company.id).then(setData).catch((e) => { setData(null); setError(extractApiError(e)); });
  }, [company?.id]);
  useEffect(() => { load(); }, [load]);

  if (!company) return <Card className="p-6"><p className="text-sm text-slate-500">Choisissez d&apos;abord une entreprise.</p></Card>;

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSending(true);
    try {
      const r = await membersApi.invite(company.id, email.trim(), role);
      toast.success(r.message, { duration: 8000 });
      setEmail('');
      load();
    } catch (err) { toast.error(extractApiError(err)); }
    finally { setSending(false); }
  };
  const change = async (m: CompanyMemberRow, r: MemberRole) => {
    try { await membersApi.changeRole(company.id, m.id, r); toast.success('Rôle modifié'); load(); }
    catch (err) { toast.error(extractApiError(err)); }
  };
  const remove = async (m: CompanyMemberRow) => {
    if (!confirm(`Retirer l'accès de ${m.first_name} ${m.last_name} au dossier ${company.name} ?`)) return;
    try { await membersApi.remove(company.id, m.id); toast.success('Accès retiré'); load(); }
    catch (err) { toast.error(extractApiError(err)); }
  };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <CardHeader title="Collaborateurs du dossier" subtitle={`Qui peut travailler sur ${company.name}`} />
        {error ? (
          <p className="text-sm text-slate-500">{error}</p>
        ) : !data ? (
          <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
        ) : (
          <div className="divide-y divide-slate-100">
            {data.owner && (
              <div className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-semibold text-brand-navy">{data.owner.first_name} {data.owner.last_name}</p>
                  <p className="text-xs text-slate-400">{data.owner.email}</p>
                </div>
                <Badge variant="blue">Titulaire</Badge>
              </div>
            )}
            {data.members.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold text-brand-navy">{m.first_name} {m.last_name}</p>
                  <p className="text-xs text-slate-400">{m.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  {m.status === 'en_attente' && <Badge variant="amber">Invitation en attente</Badge>}
                  <select value={m.role} onChange={(e) => change(m, e.target.value as MemberRole)} className="input py-1.5 text-sm w-40">
                    {ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  <button onClick={() => remove(m)} title="Retirer l'accès" className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
            {data.members.length === 0 && (
              <p className="py-3 text-sm text-slate-500">Personne d&apos;autre n&apos;a accès à ce dossier pour l&apos;instant.</p>
            )}
          </div>
        )}
      </Card>

      {!error && (
        <Card className="p-6">
          <CardHeader title="Inviter une personne" subtitle="Votre comptable, votre client ou un collaborateur du cabinet" />
          <form onSubmit={invite} className="space-y-4">
            <div>
              <label className="label">Adresse email</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="nom@cabinet.com" />
            </div>
            <div>
              <label className="label">Rôle</label>
              <div className="grid sm:grid-cols-3 gap-2">
                {ROLE_OPTIONS.map((o) => (
                  <button type="button" key={o.value} onClick={() => setRole(o.value)}
                    className={cn('text-left p-3 rounded-xl border text-sm transition-all',
                      role === o.value ? 'border-brand-orange bg-brand-orange/5' : 'border-slate-200 hover:border-slate-300')}>
                    <span className="font-semibold text-brand-navy block">{o.label}</span>
                    <span className="text-xs text-slate-500">{o.desc}</span>
                  </button>
                ))}
              </div>
            </div>
            <button type="submit" disabled={sending} className="btn-primary flex items-center gap-2">
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />} Envoyer l&apos;invitation
            </button>
            <p className="text-xs text-slate-400">
              La personne reçoit un email et accepte depuis son compte (Paramètres → Invitations reçues).
              Si elle n&apos;a pas encore de compte, elle est invitée à en créer un gratuitement avec cette adresse.
            </p>
          </form>
        </Card>
      )}
    </div>
  );
}

// ── Section : Invitations reçues ──────────────────────────────
function InvitationsInbox() {
  const [rows, setRows] = useState<PendingInvitation[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => { membersApi.myInvitations().then(setRows).catch(() => setRows([])); }, []);
  useEffect(() => { load(); }, [load]);

  const respond = async (inv: PendingInvitation, accept: boolean) => {
    setBusy(inv.id);
    try {
      await membersApi.respond(inv.id, accept);
      toast.success(accept ? `Vous avez maintenant accès au dossier ${inv.company.name}` : 'Invitation refusée');
      if (accept) {
        const r = await companiesApi.list();
        useCompanyStore.getState().setCompanies([...r.owned, ...r.shared]);
      }
      load();
    } catch (err) { toast.error(extractApiError(err)); }
    finally { setBusy(null); }
  };

  return (
    <Card className="p-6">
      <CardHeader title="Invitations reçues" subtitle="Dossiers sur lesquels on vous invite à travailler" />
      {!rows ? <Loader2 className="w-5 h-5 animate-spin text-slate-400" /> : rows.length === 0 ? (
        <p className="text-sm text-slate-500">Aucune invitation en attente.</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {rows.map((inv) => (
            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="text-sm font-semibold text-brand-navy">{inv.company.name}</p>
                <p className="text-xs text-slate-500">
                  {inv.inviter ? `Invité par ${inv.inviter} · ` : ''}Rôle : {roleLabel(inv.role)} · {SYSTEM_LABELS[inv.company.accounting_system as AccountingSystem] ?? inv.company.accounting_system}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button disabled={busy === inv.id} onClick={() => respond(inv, true)} className="btn-primary flex items-center gap-1.5 py-1.5">
                  <Check className="w-4 h-4" /> Accepter
                </button>
                <button disabled={busy === inv.id} onClick={() => respond(inv, false)} className="btn-secondary flex items-center gap-1.5 py-1.5">
                  <X className="w-4 h-4" /> Refuser
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
