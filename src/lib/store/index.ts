// ============================================================
//  VISION R+ — Store Zustand
//  État global : auth + entreprise active
// ============================================================
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import Cookies from 'js-cookie';
import type { User, Company, FiscalYear } from '@/types';

// ── Auth Store ────────────────────────────────────────────────
interface AuthState {
  user:          User | null;
  isAuthenticated: boolean;
  setUser:       (user: User, access_token: string, refresh_token: string) => void;
  /** Met à jour le profil gardé en mémoire (ex. plan après un abonnement). */
  patchUser:     (patch: Partial<User>) => void;
  logout:        () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user:            null,
      isAuthenticated: false,

      setUser: (user, access_token, refresh_token) => {
        // Changement de compte sur le même navigateur : oublier l'entreprise
        // mémorisée du compte précédent (sinon on retombe sur ses données).
        const previous = get().user;
        if (!previous || previous.id !== user.id) {
          useCompanyStore.getState().clear();
        }
        // Stocker les tokens dans les cookies (HttpOnly idéal mais on utilise js-cookie)
        Cookies.set('access_token',  access_token,  { expires: 7,  secure: true, sameSite: 'strict' });
        Cookies.set('refresh_token', refresh_token, { expires: 30, secure: true, sameSite: 'strict' });
        set({ user, isAuthenticated: true });
      },

      patchUser: (patch) => {
        const user = get().user;
        if (user) set({ user: { ...user, ...patch } });
      },

      logout: () => {
        Cookies.remove('access_token');
        Cookies.remove('refresh_token');
        set({ user: null, isAuthenticated: false });
        // Vider aussi le store entreprise
        useCompanyStore.getState().clear();
        if (typeof window !== 'undefined') {
          window.location.href = '/auth/login';
        }
      },
    }),
    {
      name:    'visionrplus-auth',
      partialize: (state) => ({ user: state.user, isAuthenticated: state.isAuthenticated }),
    },
  ),
);

// ── Company Store ─────────────────────────────────────────────
interface CompanyState {
  activeCompany:    Company | null;
  activeFiscalYear: FiscalYear | null;
  companies:        Company[];
  /** Chargement de la liste depuis le serveur (non enregistré dans le navigateur) */
  companiesStatus:  'idle' | 'loading' | 'ready' | 'error';
  setActiveCompany:    (company: Company) => void;
  setActiveFiscalYear: (fy: FiscalYear) => void;
  setCompanies:        (companies: Company[]) => void;
  setCompaniesStatus:  (status: CompanyState['companiesStatus']) => void;
  clear:               () => void;
}

export const useCompanyStore = create<CompanyState>()(
  persist(
    (set) => ({
      activeCompany:    null,
      activeFiscalYear: null,
      companies:        [],
      companiesStatus:  'idle',

      setActiveCompany: (company) => {
        set({ activeCompany: company });
        // Sélectionner automatiquement l'exercice en cours
        const currentFY = company.fiscal_years?.find((fy) => !fy.is_closed);
        if (currentFY) set({ activeFiscalYear: currentFY });
      },

      setActiveFiscalYear: (fy) => set({ activeFiscalYear: fy }),

      setCompanies: (companies) => {
        set({ companies, companiesStatus: 'ready' });
        const current = useCompanyStore.getState().activeCompany;
        // Vérifier que l'entreprise active appartient bien à cet utilisateur
        const isAccessible = current && companies.some((c) => c.id === current.id);
        if (!isAccessible) {
          if (companies.length > 0) {
            useCompanyStore.getState().setActiveCompany(companies[0]);
          } else {
            set({ activeCompany: null, activeFiscalYear: null });
          }
          return;
        }
        // Données à jour (nouvel exercice créé, exercice clôturé…)
        const fresh = companies.find((c) => c.id === current.id)!;
        const fyId  = useCompanyStore.getState().activeFiscalYear?.id;
        const years = fresh.fiscal_years;
        if (!years) { set({ activeCompany: { ...current, ...fresh } }); return; }
        set({
          activeCompany:    fresh,
          activeFiscalYear: years.find((fy) => fy.id === fyId)
            ?? years.find((fy) => !fy.is_closed) ?? years[0] ?? null,
        });
      },

      setCompaniesStatus: (companiesStatus) => set({ companiesStatus }),

      clear: () => set({ activeCompany: null, activeFiscalYear: null, companies: [], companiesStatus: 'idle' }),
    }),
    {
      name: 'visionrplus-company',
      partialize: (state) => ({
        activeCompany:    state.activeCompany,
        activeFiscalYear: state.activeFiscalYear,
      }),
    },
  ),
);

// ── Session rechargée depuis le navigateur ───────────────────
/**
 * Vrai une fois la session enregistrée relue depuis le navigateur.
 * Tant que c'est faux, `isAuthenticated` vaut encore sa valeur par
 * défaut (false) : une page ne doit pas renvoyer vers la connexion avant.
 */
export function useAuthHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const unsub = useAuthStore.persist.onFinishHydration(() => setHydrated(true));
    setHydrated(useAuthStore.persist.hasHydrated());
    return unsub;
  }, []);
  return hydrated;
}
