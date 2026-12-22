// ============================================================
//  VISION R+ — Client API (Axios)
//  Toutes les méthodes de consommation de l'API REST backend
// ============================================================
import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import Cookies from 'js-cookie';
import type {
  AuthResponse, User,
  Company, CompanyStats, FiscalYear,
  AccountsResponse, Account,
  PaginatedEntries, JournalEntry,
  IncomeStatement, BalanceSheet, Dashboard,
  LoginForm, RegisterForm, CreateEntryForm,
  ComparativeStatement, StatementPeriodParams,
  SyscohadaBalanceSheet, SyscohadaIncomeStatement, TrialBalanceImportReport,
} from '@/types';

// ── Instance Axios ────────────────────────────────────────────
const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL
    ? `${process.env.NEXT_PUBLIC_API_URL}/api/v1`
    : '/api/v1',
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
});

// ── Intercepteur requête : injecter le token JWT ──────────────
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = Cookies.get('access_token');
  if (token && config.headers) {
    config.headers['Authorization'] = `Bearer ${token}`;
  }
  return config;
});

// ── Intercepteur réponse : gérer les 401 (token expiré) ──────
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    // Sur /auth/login et /auth/register, un 401 signifie « identifiants incorrects » :
    // on laisse la page afficher le message au lieu de la recharger.
    const url = error.config?.url ?? '';
    const isAuthForm = url.includes('/auth/login') || url.includes('/auth/register');
    if (error.response?.status === 401 && !isAuthForm) {
      Cookies.remove('access_token');
      Cookies.remove('refresh_token');
      if (typeof window !== 'undefined') {
        window.location.href = '/auth/login';
      }
    }
    return Promise.reject(error);
  },
);

// ─────────────────────────────────────────────────────────────
//  AUTH
// ─────────────────────────────────────────────────────────────
export const authApi = {
  login: (data: LoginForm) =>
    api.post<AuthResponse>('/auth/login', data).then((r) => r.data),

  register: (data: RegisterForm) =>
    api.post<AuthResponse>('/auth/register', data).then((r) => r.data),

  me: () =>
    api.get<User>('/auth/me').then((r) => r.data),

  acceptTerms: (version: string) =>
    api.post<{ accepted_version: string }>('/auth/accept-terms', { version }).then((r) => r.data),

  /** Fermeture du compte (données conservées 90 jours puis supprimées) */
  closeAccount: (password: string, confirmation: string) =>
    api.post<{ closed_at: string; deletion_on: string }>('/auth/close-account', { password, confirmation }).then((r) => r.data),

  /** Envoie un lien de réinitialisation (réponse identique que le compte existe ou non) */
  forgotPassword: (email: string) =>
    api.post<{ message: string }>('/auth/forgot-password', { email }).then((r) => r.data),

  /** Nouveau mot de passe à partir du lien reçu par email */
  resetPassword: (token: string, newPassword: string) =>
    api.post<{ message: string }>('/auth/reset-password', { token, new_password: newPassword }).then((r) => r.data),

  /** Confirme l'adresse à partir du lien de l'email de bienvenue */
  verifyEmail: (token: string) =>
    api.post<{ message: string }>('/auth/verify-email', { token }).then((r) => r.data),

  changePassword: (currentPassword: string, newPassword: string) =>
    api.patch<{ message: string }>('/auth/change-password', {
      current_password: currentPassword,
      new_password:     newPassword,
    }).then((r) => r.data),
};

// ─────────────────────────────────────────────────────────────
//  ABONNEMENT (Stripe + Mobile Money)
// ─────────────────────────────────────────────────────────────
export type PaidPlan = 'pro' | 'cabinet';
export interface SubscriptionInfo {
  currentPlan: 'free' | PaidPlan;
  subscription: null | {
    plan: PaidPlan; status: 'essai' | 'actif' | 'expire' | 'annule';
    provider: 'stripe' | 'mobile_money';
    current_period_end: string | null; trial_ends_at: string | null; cancel_at_period_end: boolean;
  };
  hadSubscription: boolean;
  prices: Record<PaidPlan, { EUR: number; XAF: number; XOF: number }>;
  providers: { stripe: boolean; stripe_test: boolean; mobile_money: boolean };
}

export const billingApi = {
  subscription: () => api.get<SubscriptionInfo>('/billing/subscription').then((r) => r.data),
  checkout:     (plan: PaidPlan) => api.post<{ url: string }>('/billing/checkout', { plan }).then((r) => r.data),
  changePlan:   (plan: PaidPlan) => api.post<{ plan: PaidPlan }>('/billing/change-plan', { plan }).then((r) => r.data),
  portal:       () => api.post<{ url: string }>('/billing/portal').then((r) => r.data),
  mobileMoney:  (data: { plan: PaidPlan; currency: 'XAF' | 'XOF'; phone: string; countryCode: string }) =>
    api.post<{ payment_url: string }>('/billing/cinetpay/checkout', data).then((r) => r.data),
};

// ─────────────────────────────────────────────────────────────
//  COMPANIES
// ─────────────────────────────────────────────────────────────
export const companiesApi = {
  list: () =>
    api.get<{ owned: Company[]; shared: Company[] }>('/companies').then((r) => r.data),

  get: (id: string) =>
    api.get<Company>(`/companies/${id}`).then((r) => r.data),

  /** Toutes les données du dossier, tous exercices (classeur Excel) */
  exportAll: (id: string) =>
    api.get(`/companies/${id}/export-all`, { responseType: 'blob' }).then((r) => r.data as Blob),

  create: (data: Partial<Company>) =>
    api.post<Company>('/companies', data).then((r) => r.data),

  createDemo: () =>
    api.post<Company>('/companies/demo', {}, { timeout: 60_000 }).then((r) => r.data),

  usage: (id: string) =>
    api.get<{ limited: boolean; used?: number; limit?: number; remaining?: number }>(`/companies/${id}/usage`)
      .then((r) => r.data),

  update: (id: string, data: Partial<Company>) =>
    api.patch<Company>(`/companies/${id}`, data).then((r) => r.data),

  remove: (id: string) =>
    api.delete(`/companies/${id}`).then((r) => r.data),

  stats: (id: string) =>
    api.get<CompanyStats>(`/companies/${id}/stats`).then((r) => r.data),

  fiscalYears: (id: string) =>
    api.get<FiscalYear[]>(`/companies/${id}/fiscal-years`).then((r) => r.data),

  createFiscalYear: (id: string, data: { label: string; start_date: string; end_date: string }) =>
    api.post<FiscalYear>(`/companies/${id}/fiscal-years`, data).then((r) => r.data),
};

// ─────────────────────────────────────────────────────────────
//  COLLABORATEURS ET INVITATIONS
// ─────────────────────────────────────────────────────────────
export type MemberRole = 'admin' | 'comptable' | 'lecture';
export interface CompanyMemberRow {
  id: string; role: MemberRole; status: 'acceptee' | 'en_attente';
  first_name: string; last_name: string; email: string; created_at: string;
}
export interface PendingInvitation {
  id: string; role: MemberRole; created_at: string; inviter: string | null;
  company: { id: string; name: string; accounting_system: string; country: string };
}
export const membersApi = {
  list: (companyId: string) =>
    api.get<{ owner: { first_name: string; last_name: string; email: string } | null; members: CompanyMemberRow[] }>(
      `/companies/${companyId}/members`).then((r) => r.data),
  invite: (companyId: string, email: string, role: MemberRole) =>
    api.post<{ status: string; message: string }>(`/companies/${companyId}/members`, { email, role }).then((r) => r.data),
  changeRole: (companyId: string, memberId: string, role: MemberRole) =>
    api.patch(`/companies/${companyId}/members/${memberId}`, { role }).then((r) => r.data),
  remove: (companyId: string, memberId: string) =>
    api.delete(`/companies/${companyId}/members/${memberId}`).then((r) => r.data),
  myInvitations: () =>
    api.get<PendingInvitation[]>('/invitations').then((r) => r.data),
  respond: (id: string, accept: boolean) =>
    api.post(`/invitations/${id}/respond`, { accept }).then((r) => r.data),
};

// ─────────────────────────────────────────────────────────────
//  ACCOUNTS
// ─────────────────────────────────────────────────────────────
export const accountsApi = {
  list: (companyId: string, params?: Record<string, string>) =>
    api.get<AccountsResponse>(`/companies/${companyId}/accounts`, { params })
       .then((r) => r.data),

  search: (companyId: string, q: string) =>
    api.get<Account[]>(`/companies/${companyId}/accounts/search`, { params: { q } })
       .then((r) => r.data),

  get: (companyId: string, accountId: string) =>
    api.get<Account>(`/companies/${companyId}/accounts/${accountId}`).then((r) => r.data),

  create: (companyId: string, data: Partial<Account>) =>
    api.post<Account>(`/companies/${companyId}/accounts`, data).then((r) => r.data),

  update: (companyId: string, accountId: string, data: Partial<Account>) =>
    api.patch<Account>(`/companies/${companyId}/accounts/${accountId}`, data)
       .then((r) => r.data),

  remove: (companyId: string, accountId: string) =>
    api.delete(`/companies/${companyId}/accounts/${accountId}`).then((r) => r.data),

  /** Comptes « ancien libellé » portant des écritures dans l'entreprise */
  legacyUsage: (companyId: string) =>
    api.get<{ id: string; code: string; label: string; lines: number }[]>(`/companies/${companyId}/accounts/legacy-usage`)
       .then((r) => r.data),

  /** Reclassement du solde d'un compte (dry_run = aperçu sans rien créer) */
  reclassify: (companyId: string, accountId: string, targetAccountId: string, dryRun: boolean) =>
    api.post<ReclassPreview>(`/companies/${companyId}/accounts/${accountId}/reclassify`, { target_account_id: targetAccountId, dry_run: dryRun })
       .then((r) => r.data),
};

export interface ReclassPreview {
  source: { id: string; code: string; label: string };
  target: { id: string; code: string; label: string };
  ecritures: { fiscal_year_id: string; exercice: string; montant: number; sens: 'debiteur' | 'crediteur'; date: string; cloture: boolean }[];
  brouillons_restants: number;
  entries_created?: number;
}

// ─────────────────────────────────────────────────────────────
//  JOURNAL
// ─────────────────────────────────────────────────────────────
export const journalApi = {
  listEntries: (companyId: string, params?: Record<string, string | number>) =>
    api.get<PaginatedEntries>(`/companies/${companyId}/entries`, { params })
       .then((r) => r.data),

  getEntry: (companyId: string, entryId: string) =>
    api.get<JournalEntry>(`/companies/${companyId}/entries/${entryId}`).then((r) => r.data),

  createEntry: (companyId: string, data: CreateEntryForm) =>
    api.post<JournalEntry>(`/companies/${companyId}/entries`, data).then((r) => r.data),

  updateEntry: (companyId: string, entryId: string, data: Partial<CreateEntryForm>) =>
    api.patch<JournalEntry>(`/companies/${companyId}/entries/${entryId}`, data)
       .then((r) => r.data),

  validateEntry: (companyId: string, entryId: string) =>
    api.post<JournalEntry>(`/companies/${companyId}/entries/${entryId}/validate`)
       .then((r) => r.data),

  deleteEntry: (companyId: string, entryId: string) =>
    api.delete(`/companies/${companyId}/entries/${entryId}`).then((r) => r.data),

  reverseEntry: (companyId: string, entryId: string, data: { reversal_date: string; libelle?: string }) =>
    api.post(`/companies/${companyId}/entries/${entryId}/reverse`, data).then((r) => r.data),

  deleteUnbalancedDrafts: (companyId: string) =>
    api.delete<{ deleted: number }>(`/companies/${companyId}/entries/unbalanced-drafts`).then((r) => r.data),

  deleteAllDrafts: (companyId: string) =>
    api.delete<{ deleted: number }>(`/companies/${companyId}/entries/all-drafts`).then((r) => r.data),

  deleteAllEntries: (companyId: string) =>
    api.delete<{ deleted: number }>(`/companies/${companyId}/entries/all-entries`).then((r) => r.data),

  importCsv: (companyId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return api.post<{ created: number; skipped: number; errors: string[] }>(
      `/companies/${companyId}/entries/import-csv`,
      form,
      { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60_000 },
    ).then((r) => r.data);
  },

  exportCsv: (companyId: string, fiscalYearId?: string) =>
    api.get<Blob>(`/companies/${companyId}/entries/export-csv`, {
      params:       fiscalYearId ? { fiscal_year_id: fiscalYearId } : undefined,
      responseType: 'blob',
    }).then((r) => r.data),
};

// ─────────────────────────────────────────────────────────────
//  ÉTATS FINANCIERS (redirige vers analytics)
// ─────────────────────────────────────────────────────────────
export const financialApi = {
  dashboard: (companyId: string, fiscalYearId: string) =>
    api.get<Dashboard>(`/companies/${companyId}/analytics/dashboard`, { params: { fiscal_year_id: fiscalYearId } })
       .then((r) => r.data),

  incomeStatement: (companyId: string, fiscalYearId: string) =>
    api.get<IncomeStatement>(`/companies/${companyId}/analytics/compte-resultat`, { params: { fiscal_year_id: fiscalYearId } })
       .then((r) => r.data),

  balanceSheet: (companyId: string, fiscalYearId: string) =>
    api.get<BalanceSheet>(`/companies/${companyId}/analytics/bilan`, { params: { fiscal_year_id: fiscalYearId } })
       .then((r) => r.data),
};

// ─────────────────────────────────────────────────────────────
//  ÉTATS COMPARATIFS (période libre, colonne N-1, postes SYSCOHADA)
//  et IMPORT D'UNE BALANCE DES COMPTES
// ─────────────────────────────────────────────────────────────
export const statementsApi = {
  incomeStatement: (companyId: string, fiscalYearId: string, params: StatementPeriodParams = {}) =>
    api.get<ComparativeStatement<Record<string, unknown>, SyscohadaIncomeStatement>>(
      `/companies/${companyId}/fiscal-years/${fiscalYearId}/income-statement`, { params },
    ).then((r) => r.data),

  balanceSheet: (companyId: string, fiscalYearId: string, params: StatementPeriodParams = {}) =>
    api.get<ComparativeStatement<Record<string, unknown>, SyscohadaBalanceSheet>>(
      `/companies/${companyId}/fiscal-years/${fiscalYearId}/balance-sheet`, { params },
    ).then((r) => r.data),

  importTrialBalance: (
    companyId: string, fiscalYearId: string, file: File,
    opts: { date?: string; dry_run?: boolean } = {},
  ) => {
    const form = new FormData();
    form.append('file', file);
    if (opts.date) form.append('date', opts.date);
    if (opts.dry_run) form.append('dry_run', 'true');
    return api.post<TrialBalanceImportReport>(
      `/companies/${companyId}/fiscal-years/${fiscalYearId}/trial-balance/import`,
      form,
      { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120_000 },
    ).then((r) => r.data);
  },
};

// ─────────────────────────────────────────────────────────────
//  IMMOBILISATIONS & AMORTISSEMENTS
// ─────────────────────────────────────────────────────────────
export const fixedAssetsApi = {
  list:  (companyId: string) =>
    api.get(`/companies/${companyId}/fixed-assets`).then(r => r.data),

  get: (companyId: string, id: string) =>
    api.get(`/companies/${companyId}/fixed-assets/${id}`).then(r => r.data),

  create: (companyId: string, data: any) =>
    api.post(`/companies/${companyId}/fixed-assets`, data).then(r => r.data),

  update: (companyId: string, id: string, data: any) =>
    api.patch(`/companies/${companyId}/fixed-assets/${id}`, data).then(r => r.data),

  dispose: (companyId: string, id: string, data: any) =>
    api.post(`/companies/${companyId}/fixed-assets/${id}/dispose`, data).then(r => r.data),

  depreciationTable: (companyId: string) =>
    api.get(`/companies/${companyId}/fixed-assets/depreciation-table`).then(r => r.data),

  postDepreciations: (companyId: string, fiscalYearId: string) =>
    api.post(`/companies/${companyId}/fixed-assets/post-depreciations/${fiscalYearId}`)
       .then(r => r.data),
};

// ─────────────────────────────────────────────────────────────
//  DOCUMENTS
// ─────────────────────────────────────────────────────────────
export const documentsApi = {
  list: (companyId: string, params?: Record<string, string>) =>
    api.get(`/companies/${companyId}/documents`, { params }).then(r => r.data),

  get: (companyId: string, id: string) =>
    api.get(`/companies/${companyId}/documents/${id}`).then(r => r.data),

  upload: (companyId: string, file: File, meta?: { document_type?: string; note?: string; journal_entry_id?: string }) => {
    const form = new FormData();
    form.append('file', file);
    if (meta?.document_type)    form.append('document_type',    meta.document_type);
    if (meta?.note)             form.append('note',             meta.note);
    if (meta?.journal_entry_id) form.append('journal_entry_id', meta.journal_entry_id);
    return api.post(`/companies/${companyId}/documents`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data);
  },

  fileUrl: (companyId: string, id: string) =>
    `${process.env.NEXT_PUBLIC_API_URL ?? ''}/api/v1/companies/${companyId}/documents/${id}/file`,

  link: (companyId: string, id: string, data: { journal_entry_id?: string }) =>
    api.patch(`/companies/${companyId}/documents/${id}/link`, data).then(r => r.data),

  delete: (companyId: string, id: string) =>
    api.delete(`/companies/${companyId}/documents/${id}`).then(r => r.data),

  stats: (companyId: string) =>
    api.get(`/companies/${companyId}/documents/stats`).then(r => r.data),
};

// ─────────────────────────────────────────────────────────────
//  FISCALITÉ & DSF
// ─────────────────────────────────────────────────────────────
export const taxApi = {
  list: (companyId: string) =>
    api.get(`/companies/${companyId}/tax-declarations`).then(r => r.data),

  create: (companyId: string, data: any) =>
    api.post(`/companies/${companyId}/tax-declarations`, data).then(r => r.data),

  validate: (companyId: string, id: string) =>
    api.patch(`/companies/${companyId}/tax-declarations/${id}/validate`).then(r => r.data),

  submit: (companyId: string, id: string) =>
    api.patch(`/companies/${companyId}/tax-declarations/${id}/submit`).then(r => r.data),

  generateDsf: (companyId: string, fiscalYearId: string) =>
    api.post(`/companies/${companyId}/dsf/generate`, { fiscal_year_id: fiscalYearId })
       .then(r => r.data),

  /** DSF SYSCOHADA au format de la liasse (Excel : bilan, compte de résultat, contrôles) */
  downloadDsfExcel: (companyId: string, fiscalYearId: string) =>
    api.get(`/companies/${companyId}/fiscal-years/${fiscalYearId}/dsf.xlsx`, { responseType: 'blob' })
       .then(r => r.data as Blob),
};

// ─────────────────────────────────────────────────────────────
//  ANALYTICS & KPIs
// ─────────────────────────────────────────────────────────────
export interface AppNotification {
  id: string; severity: 'critique' | 'attention' | 'info'; title: string; message: string; href: string;
}

export const analyticsApi = {
  notifications: (companyId: string, fiscalYearId?: string) =>
    api.get<AppNotification[]>(`/companies/${companyId}/analytics/notifications`, { params: fiscalYearId ? { fiscal_year_id: fiscalYearId } : {} })
       .then((r) => r.data),

  dashboard: (companyId: string, fiscalYearId: string) =>
    api.get(`/companies/${companyId}/analytics/dashboard`, { params: { fiscal_year_id: fiscalYearId } })
       .then(r => r.data),

  kpis: (companyId: string, fiscalYearId: string) =>
    api.get(`/companies/${companyId}/analytics/kpis`, { params: { fiscal_year_id: fiscalYearId } })
       .then(r => r.data),

  balance: (companyId: string, fiscalYearId: string) =>
    api.get(`/companies/${companyId}/analytics/balance`, { params: { fiscal_year_id: fiscalYearId } })
       .then(r => r.data),

  grandLivre: (companyId: string, fiscalYearId: string, accountCode?: string) =>
    api.get(`/companies/${companyId}/analytics/grand-livre`, {
      params: { fiscal_year_id: fiscalYearId, ...(accountCode && { account_code: accountCode }) },
    }).then(r => r.data),

  exportFec: (companyId: string, fiscalYearId: string) =>
    api.get<Blob>(`/companies/${companyId}/analytics/export-fec`, {
      params:       { fiscal_year_id: fiscalYearId },
      responseType: 'blob',
    }).then(r => r.data),

  bilan: (companyId: string, fiscalYearId: string) =>
    api.get(`/companies/${companyId}/analytics/bilan`, { params: { fiscal_year_id: fiscalYearId } })
       .then(r => r.data),

  compteResultat: (companyId: string, fiscalYearId: string) =>
    api.get(`/companies/${companyId}/analytics/compte-resultat`, { params: { fiscal_year_id: fiscalYearId } })
       .then(r => r.data),
};

// ─────────────────────────────────────────────────────────────
//  BANQUE
// ─────────────────────────────────────────────────────────────
export const bankApi = {
  getAccounts: (companyId: string) =>
    api.get(`/companies/${companyId}/bank/accounts`).then(r => r.data),

  createAccount: (companyId: string, data: any) =>
    api.post(`/companies/${companyId}/bank/accounts`, data).then(r => r.data),

  getTransactions: (companyId: string, accountId: string) =>
    api.get(`/companies/${companyId}/bank/accounts/${accountId}/transactions`).then(r => r.data),

  importTransactions: (companyId: string, accountId: string, transactions: any[]) =>
    api.post(`/companies/${companyId}/bank/accounts/${accountId}/import`, { transactions })
       .then(r => r.data),

  getUnreconciled: (companyId: string, accountId: string) =>
    api.get(`/companies/${companyId}/bank/accounts/${accountId}/unreconciled`).then(r => r.data),

  reconcile: (companyId: string, bankTransactionId: string, journalLineId: string) =>
    api.post(`/companies/${companyId}/bank/reconcile`, {
      bank_transaction_id: bankTransactionId,
      journal_line_id:     journalLineId,
    }).then(r => r.data),
};

// ── Helpers ───────────────────────────────────────────────────
export const extractApiError = (err: unknown): string => {
  if (axios.isAxiosError(err)) {
    // Erreur réseau (pas de réponse du serveur)
    if (!err.response) {
      if (err.code === 'ECONNABORTED') {
        return 'Le serveur met trop de temps à répondre. Réessayez dans quelques secondes.';
      }
      return 'Impossible de joindre le serveur. Vérifiez votre connexion internet et réessayez.';
    }
    const msg = (err.response?.data as any)?.message;
    if (Array.isArray(msg)) return msg.join(' · ');
    return msg ?? err.message;
  }
  return 'Erreur inattendue';
};

export default api;
