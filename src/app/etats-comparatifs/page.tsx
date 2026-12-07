'use client';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Scale, CheckCircle2, AlertTriangle, Upload, Printer, ChevronRight, ChevronDown, FileSpreadsheet, X,
} from 'lucide-react';
import Header from '@/components/layout/Header';
import { Card, Spinner, ErrorMessage } from '@/components/ui';
import { companiesApi, statementsApi, extractApiError } from '@/lib/api/client';
import { useCompanyStore } from '@/lib/store';
import { cn } from '@/lib/utils';
import ExportMenu from '@/components/export/ExportMenu';
import type { ExportDocument } from '@/lib/export';
import {
  simpleBalanceSheetDocument, simpleIncomeStatementDocument,
  syscohadaBalanceSheetDocument, syscohadaIncomeStatementDocument,
} from '@/lib/export/documents';
import type {
  ActifAmounts, ComparativeStatement, FiscalYear, StatementAccountLine, StatementPeriodInfo,
  SyscohadaActifLine, SyscohadaAmountLine, SyscohadaBalanceSheet, SyscohadaIncomeStatement,
  TrialBalanceImportReport,
} from '@/types';

type Tab = 'bilan' | 'resultat';
type BalanceResponse = ComparativeStatement<Record<string, unknown>, SyscohadaBalanceSheet>;
type IncomeResponse  = ComparativeStatement<Record<string, unknown>, SyscohadaIncomeStatement>;

const day = (iso: string) => iso.slice(0, 10);
const fr  = (iso: string) => day(iso).split('-').reverse().join('/');

function useAmountFormat(currency?: string) {
  return useMemo(() => {
    const noDecimals = currency === 'XAF' || currency === 'XOF';
    const nf = new Intl.NumberFormat('fr-FR', {
      minimumFractionDigits: noDecimals ? 0 : 2,
      maximumFractionDigits: noDecimals ? 0 : 2,
    });
    return (v: number | null | undefined) => (v === null || v === undefined ? '—' : v === 0 ? '–' : nf.format(v));
  }, [currency]);
}

/** Pourcentage arrondi à 0,1 (sans « -0 % »). */
const fmtPct = (x: number) => {
  const r = Math.round(x * 10) / 10;
  return `${(r === 0 ? 0 : r).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
};

const pct = (a: number, b: number | null) => {
  if (b === null || b === 0) return '—';
  return fmtPct(((a - b) / Math.abs(b)) * 100);
};

export default function EtatsComparatifsPage() {
  const { activeCompany, activeFiscalYear } = useCompanyStore();
  const fmt = useAmountFormat(activeCompany?.currency);

  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);
  const [fyId, setFyId]       = useState<string>('');
  const [start, setStart]     = useState('');
  const [end, setEnd]         = useState('');
  const [compare, setCompare] = useState(true);
  const [cmpStart, setCmpStart] = useState('');
  const [cmpEnd, setCmpEnd]     = useState('');
  const [tab, setTab]         = useState<Tab>('bilan');

  const [bilan, setBilan]     = useState<BalanceResponse | null>(null);
  const [cr, setCr]           = useState<IncomeResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);

  // Exercices de l'entreprise
  const loadFiscalYears = useCallback(async () => {
    if (!activeCompany) return;
    const list = await companiesApi.fiscalYears(activeCompany.id);
    list.sort((a, b) => b.start_date.localeCompare(a.start_date));
    setFiscalYears(list);
    return list;
  }, [activeCompany?.id]);

  useEffect(() => {
    loadFiscalYears().then((list) => {
      if (!list?.length) return;
      const fy = list.find((f) => f.id === activeFiscalYear?.id) ?? list[0];
      setFyId(fy.id);
      setStart(day(fy.start_date));
      setEnd(day(fy.end_date));
    }).catch((e) => setError(extractApiError(e)));
  }, [loadFiscalYears, activeFiscalYear?.id]);

  const fy = fiscalYears.find((f) => f.id === fyId);

  const load = useCallback(async () => {
    if (!activeCompany || !fyId) return;
    setLoading(true);
    setError(null);
    const params = {
      start_date: start || undefined,
      end_date: end || undefined,
      compare,
      compare_start_date: compare && cmpStart ? cmpStart : undefined,
      compare_end_date: compare && cmpEnd ? cmpEnd : undefined,
    };
    try {
      const [b, c] = await Promise.all([
        statementsApi.balanceSheet(activeCompany.id, fyId, params),
        statementsApi.incomeStatement(activeCompany.id, fyId, params),
      ]);
      setBilan(b);
      setCr(c);
    } catch (e) {
      setError(extractApiError(e));
    } finally {
      setLoading(false);
    }
  }, [activeCompany?.id, fyId, start, end, compare, cmpStart, cmpEnd]);

  // Chargement initial et au changement d'exercice
  useEffect(() => { if (fyId && start && end) load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [fyId]);

  const onFiscalYearChange = (id: string) => {
    const f = fiscalYears.find((x) => x.id === id);
    setFyId(id);
    if (f) { setStart(day(f.start_date)); setEnd(day(f.end_date)); }
  };

  if (!activeCompany) {
    return (
      <div className="flex-1 min-w-0 flex flex-col">
        <Header title="États comparatifs" subtitle="—" />
        <div className="flex-1 p-6 flex items-center justify-center">
          <p className="text-sm text-slate-400">Sélectionnez une entreprise.</p>
        </div>
      </div>
    );
  }

  const isOhada = activeCompany.accounting_system === 'ohada';
  const period   = tab === 'bilan' ? bilan?.period : cr?.period;
  const previous = tab === 'bilan' ? bilan?.previous?.period : cr?.previous?.period;
  const reason   = tab === 'bilan' ? bilan?.previous_unavailable_reason : cr?.previous_unavailable_reason;

  // Export du document de l'onglet affiché (PDF ou Excel)
  const buildExport = ({ detail }: { detail: boolean }): ExportDocument | null => {
    if (!bilan || !cr) return null;
    const company = { company: activeCompany.name, currency: activeCompany.currency };
    if (tab === 'bilan') {
      const p = bilan.period, q = bilan.previous?.period;
      const meta = {
        ...company,
        period: `${p.fiscal_year_label} - bilan au ${fr(p.end_date)}${q ? ` (comparé au ${fr(q.end_date)})` : ''}`,
        nLabel: fr(p.end_date), n1Label: q ? fr(q.end_date) : undefined,
      };
      return isOhada && bilan.syscohada
        ? syscohadaBalanceSheetDocument(bilan.syscohada, meta, !!bilan.previous, detail)
        : simpleBalanceSheetDocument(bilan as never, (bilan.previous ?? null) as never, meta);
    }
    const p = cr.period, q = cr.previous?.period;
    const span = (x: StatementPeriodInfo) => `${fr(x.start_date)} - ${fr(x.end_date)}`;
    const meta = {
      ...company,
      period: `${p.fiscal_year_label} - du ${fr(p.start_date)} au ${fr(p.end_date)}${q ? ` (comparé au ${fr(q.start_date)} - ${fr(q.end_date)})` : ''}`,
      nLabel: span(p), n1Label: q ? span(q) : undefined,
    };
    return isOhada && cr.syscohada
      ? syscohadaIncomeStatementDocument(cr.syscohada, meta, !!cr.previous, detail)
      : simpleIncomeStatementDocument(cr as never, (cr.previous ?? null) as never, meta);
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <Header
        title="États comparatifs"
        subtitle={isOhada ? 'Bilan et compte de résultat SYSCOHADA révisé — N et N-1' : 'Bilan et compte de résultat — N et N-1'}
        actions={
          <div className="flex items-center gap-2 print:hidden">
            <button className="btn-secondary text-xs" onClick={() => setShowImport((v) => !v)}>
              <Upload className="w-3.5 h-3.5" /> Importer une balance
            </button>
            <ExportMenu
              build={buildExport}
              disabled={!bilan || !cr}
              detailOption={isOhada}
              label={tab === 'bilan' ? 'Exporter le bilan' : 'Exporter le compte de résultat'}
            />
            <button className="btn-secondary text-xs" onClick={() => window.print()} disabled={!bilan}>
              <Printer className="w-3.5 h-3.5" /> Imprimer
            </button>
          </div>
        }
      />

      <div className="flex-1 p-6 space-y-5 animate-fade-in max-w-6xl">
        {showImport && (
          <ImportPanel
            companyId={activeCompany.id}
            fiscalYears={fiscalYears}
            defaultFiscalYearId={fyId}
            fmt={fmt}
            onClose={() => setShowImport(false)}
            onImported={async (fiscalYearId) => {
              await loadFiscalYears();
              if (fiscalYearId === fyId) load();
            }}
          />
        )}

        {/* ── Période ─────────────────────────────────── */}
        <Card className="print:hidden">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3 items-end">
            <div className="col-span-2">
              <label className="label">Exercice</label>
              <select className="input" value={fyId} onChange={(e) => onFiscalYearChange(e.target.value)}>
                {fiscalYears.map((f) => (
                  <option key={f.id} value={f.id}>{f.label} ({fr(f.start_date)} – {fr(f.end_date)})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Du</label>
              <input type="date" className="input" value={start} min={fy ? day(fy.start_date) : undefined} max={end || undefined} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div>
              <label className="label">Au</label>
              <input type="date" className="input" value={end} min={start || undefined} max={fy ? day(fy.end_date) : undefined} onChange={(e) => setEnd(e.target.value)} />
            </div>
            <div className="col-span-2 flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />
                Colonne N-1
              </label>
              <button className="btn-primary text-xs ml-auto" onClick={load} disabled={loading || !fyId}>
                {loading ? <Spinner size="sm" /> : null} Afficher
              </button>
            </div>
            {compare && (
              <>
                <div className="col-span-2 text-[11px] text-slate-400 self-center">
                  Période N-1 : par défaut les mêmes dates un an plus tôt.
                </div>
                <div>
                  <label className="label">N-1 du</label>
                  <input type="date" className="input" value={cmpStart} onChange={(e) => setCmpStart(e.target.value)} />
                </div>
                <div>
                  <label className="label">N-1 au</label>
                  <input type="date" className="input" value={cmpEnd} onChange={(e) => setCmpEnd(e.target.value)} />
                </div>
              </>
            )}
          </div>
          <p className="text-[11px] text-slate-400 mt-3">
            Le bilan est arrêté à la date de fin (cumul depuis le début de l’exercice) ; le compte de résultat porte sur la période choisie.
          </p>
        </Card>

        {error && <ErrorMessage message={error} />}
        {loading && !bilan && <div className="flex items-center justify-center py-24"><Spinner size="lg" /></div>}

        {bilan && cr && (
          <>
            {/* ── Onglets ───────────────────────────────── */}
            <div className="flex items-center gap-2 print:hidden">
              {(['bilan', 'resultat'] as Tab[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={cn('px-4 py-2 rounded-xl text-xs font-semibold border',
                    tab === t ? 'bg-brand-navy text-white border-brand-navy' : 'bg-white text-slate-600 border-slate-200')}
                >
                  {t === 'bilan' ? 'Bilan' : 'Compte de résultat'}
                </button>
              ))}
              <span className="ml-auto text-xs text-slate-500">
                {period && <>N : {periodLabel(period, tab)}</>}
                {previous && <> · N-1 : {periodLabel(previous, tab)}</>}
              </span>
            </div>
            {reason && compare && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-4 py-2">{reason}</p>
            )}

            {!isOhada || !bilan.syscohada || !cr.syscohada ? (
              <SimpleTotals bilan={bilan} cr={cr} fmt={fmt} />
            ) : tab === 'bilan' ? (
              <BilanView data={bilan.syscohada} fmt={fmt} hasN1={!!bilan.previous} period={bilan.period} previous={bilan.previous?.period} />
            ) : (
              <ResultatView data={cr.syscohada} fmt={fmt} hasN1={!!cr.previous} period={cr.period} previous={cr.previous?.period} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function periodLabel(p: StatementPeriodInfo, tab: Tab) {
  return tab === 'bilan' ? `au ${fr(p.end_date)}` : `du ${fr(p.start_date)} au ${fr(p.end_date)}`;
}

// ══════════════════════════════════════════════════════════════
//  BILAN
// ══════════════════════════════════════════════════════════════
function BilanView({ data, fmt, hasN1, period, previous }: {
  data: SyscohadaBalanceSheet; fmt: (v: number | null) => string; hasN1: boolean;
  period: StatementPeriodInfo; previous?: StatementPeriodInfo;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const toggle = (ref: string) => setOpen((o) => ({ ...o, [ref]: !o[ref] }));
  const visibleActif  = data.actif.filter((l) => l.total || l.n.net !== 0 || (l.n1 && l.n1.net !== 0) || l.n.brut !== 0);
  const visiblePassif = data.passif.filter((l) => l.total || l.n !== 0 || (l.n1 ?? 0) !== 0);
  const nLabel  = `au ${fr(period.end_date)}`;
  const n1Label = previous ? `au ${fr(previous.end_date)}` : 'N-1';

  return (
    <div className="space-y-5">
      <BalanceBanner data={data} fmt={fmt} />

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-surface-secondary text-slate-500">
              <th className="text-left px-3 py-2 w-12">Réf.</th>
              <th className="text-left px-3 py-2">ACTIF</th>
              <th className="text-right px-3 py-2">Brut {nLabel}</th>
              <th className="text-right px-3 py-2">Amort. / dépréc.</th>
              <th className="text-right px-3 py-2">Net {nLabel}</th>
              {hasN1 && <th className="text-right px-3 py-2">Net {n1Label}</th>}
              {hasN1 && <th className="text-right px-3 py-2">Variation</th>}
              {hasN1 && <th className="text-right px-3 py-2">%</th>}
            </tr>
          </thead>
          <tbody>
            {visibleActif.map((l) => (
              <Fragment key={l.ref}>
                <ActifRow line={l} fmt={fmt} hasN1={hasN1} open={!!open[l.ref]} onToggle={() => toggle(l.ref)} />
                {open[l.ref] && l.comptes.map((c) => (
                  <AccountRow key={c.code} c={c} fmt={fmt} hasN1={hasN1} cols={hasN1 ? 4 : 2} />
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-surface-secondary text-slate-500">
              <th className="text-left px-3 py-2 w-12">Réf.</th>
              <th className="text-left px-3 py-2">PASSIF</th>
              <th className="text-right px-3 py-2">Net {nLabel}</th>
              {hasN1 && <th className="text-right px-3 py-2">Net {n1Label}</th>}
              {hasN1 && <th className="text-right px-3 py-2">Variation</th>}
              {hasN1 && <th className="text-right px-3 py-2">%</th>}
            </tr>
          </thead>
          <tbody>
            {visiblePassif.map((l) => (
              <Fragment key={l.ref}>
                <AmountRow line={l} fmt={fmt} hasN1={hasN1} open={!!open[l.ref]} onToggle={() => toggle(l.ref)} />
                {open[l.ref] && l.comptes.map((c) => (
                  <AccountRow key={c.code} c={c} fmt={fmt} hasN1={hasN1} cols={0} />
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </Card>

      {data.non_classes.length > 0 && (
        <p className="text-xs text-amber-700">
          Comptes non repris dans le bilan : {data.non_classes.map((c) => c.code).join(', ')}.
        </p>
      )}
    </div>
  );
}

function BalanceBanner({ data, fmt }: { data: SyscohadaBalanceSheet; fmt: (v: number | null) => string }) {
  return (
    <div className={cn('rounded-2xl p-4 flex items-center gap-4 border',
      data.is_balanced ? 'bg-emerald-50 border-emerald-100' : 'bg-amber-50 border-amber-100')}>
      {data.is_balanced
        ? <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
        : <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />}
      <div className="text-xs">
        <p className={cn('font-bold', data.is_balanced ? 'text-emerald-700' : 'text-amber-700')}>
          {data.is_balanced ? 'Bilan équilibré — total actif = total passif' : 'Bilan déséquilibré'}
        </p>
        <p className="text-slate-500 mt-0.5">
          N : {fmt(data.total_actif.n)} / {fmt(data.total_passif.n)}
          {data.total_actif.n1 !== null && <> · N-1 : {fmt(data.total_actif.n1)} / {fmt(data.total_passif.n1)}</>}
          {!data.is_balanced && <> · écart N {fmt(data.ecart.n)}{data.ecart.n1 !== null && <>, N-1 {fmt(data.ecart.n1)}</>}</>}
        </p>
      </div>
      <Scale className="w-5 h-5 text-slate-300 ml-auto" />
    </div>
  );
}

function RefCell({ line, open, onToggle }: { line: { ref: string; total: boolean; comptes: unknown[] }; open: boolean; onToggle: () => void }) {
  const expandable = !line.total && line.comptes.length > 0;
  return (
    <td className="px-3 py-2 font-mono text-[11px] text-slate-400 whitespace-nowrap">
      {expandable ? (
        <button onClick={onToggle} className="inline-flex items-center gap-0.5 hover:text-brand-navy print:hidden">
          {open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}{line.ref}
        </button>
      ) : null}
      <span className={cn(expandable && 'hidden print:inline')}>{line.ref}</span>
    </td>
  );
}

function ActifRow({ line, fmt, hasN1, open, onToggle }: {
  line: SyscohadaActifLine; fmt: (v: number | null) => string; hasN1: boolean; open: boolean; onToggle: () => void;
}) {
  const n1: ActifAmounts | null = line.n1;
  return (
    <tr className={cn('border-b border-slate-50', line.total && 'bg-blue-50/60 font-bold text-blue-800')}>
      <RefCell line={line} open={open} onToggle={onToggle} />
      <td className="px-3 py-2">{line.label}</td>
      <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{fmt(line.n.brut)}</td>
      <td className="px-3 py-2 text-right font-mono whitespace-nowrap text-slate-500">{fmt(line.n.amort)}</td>
      <td className="px-3 py-2 text-right font-mono whitespace-nowrap font-semibold">{fmt(line.n.net)}</td>
      {hasN1 && <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{fmt(n1?.net ?? 0)}</td>}
      {hasN1 && <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{fmt(line.n.net - (n1?.net ?? 0))}</td>}
      {hasN1 && <td className="px-3 py-2 text-right font-mono whitespace-nowrap text-slate-500">{pct(line.n.net, n1?.net ?? 0)}</td>}
    </tr>
  );
}

function AmountRow({ line, fmt, hasN1, open, onToggle, extra }: {
  line: SyscohadaAmountLine; fmt: (v: number | null) => string; hasN1: boolean; open: boolean; onToggle: () => void;
  extra?: (v: number | null) => React.ReactNode;
}) {
  const n1 = line.n1 ?? 0;
  return (
    <tr className={cn('border-b border-slate-50', line.total && 'bg-emerald-50/60 font-bold text-emerald-800')}>
      <RefCell line={line} open={open} onToggle={onToggle} />
      <td className="px-3 py-2">{line.label}</td>
      <td className="px-3 py-2 text-right font-mono whitespace-nowrap font-semibold">{fmt(line.n)}</td>
      {extra && <td className="px-3 py-2 text-right font-mono whitespace-nowrap text-slate-500">{extra(line.n)}</td>}
      {hasN1 && <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{fmt(n1)}</td>}
      {hasN1 && extra && <td className="px-3 py-2 text-right font-mono whitespace-nowrap text-slate-500">{extra(line.n1)}</td>}
      {hasN1 && <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{fmt(line.n - n1)}</td>}
      {hasN1 && <td className="px-3 py-2 text-right font-mono whitespace-nowrap text-slate-500">{pct(line.n, n1)}</td>}
    </tr>
  );
}

function AccountRow({ c, fmt, hasN1, cols }: { c: StatementAccountLine; fmt: (v: number | null) => string; hasN1: boolean; cols: number }) {
  // cols : nombre de colonnes vides à insérer avant le montant N (brut / amort. à l'actif)
  return (
    <tr className="text-[11px] text-slate-500 bg-slate-50/50">
      <td />
      <td className="px-3 py-1.5 pl-6"><span className="font-mono mr-2">{c.code}</span>{c.label}</td>
      {cols > 0 && <td /> }
      {cols > 0 && <td /> }
      <td className="px-3 py-1.5 text-right font-mono whitespace-nowrap">{fmt(c.n)}</td>
      {hasN1 && <td className="px-3 py-1.5 text-right font-mono whitespace-nowrap">{fmt(c.n1 ?? 0)}</td>}
      {hasN1 && <td className="px-3 py-1.5 text-right font-mono whitespace-nowrap">{fmt(c.n - (c.n1 ?? 0))}</td>}
      {hasN1 && <td />}
    </tr>
  );
}

// ══════════════════════════════════════════════════════════════
//  COMPTE DE RÉSULTAT
// ══════════════════════════════════════════════════════════════
function ResultatView({ data, fmt, hasN1, period, previous }: {
  data: SyscohadaIncomeStatement; fmt: (v: number | null) => string; hasN1: boolean;
  period: StatementPeriodInfo; previous?: StatementPeriodInfo;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const ca = data.chiffre_affaires;
  const visible = data.lines.filter((l) => l.total || l.n !== 0 || (l.n1 ?? 0) !== 0);
  const pctOfCa = (base: number | null) => (v: number | null) =>
    v === null || !base ? '—' : fmtPct((v / base) * 100);
  // % du CA : colonne N utilise le CA N, colonne N-1 le CA N-1
  const extraN  = pctOfCa(ca.n);
  const extraN1 = pctOfCa(ca.n1);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl p-4 border bg-white border-slate-100 text-xs flex flex-wrap gap-6">
        <div><p className="text-slate-400">Chiffre d’affaires N</p><p className="font-mono font-bold text-sm">{fmt(ca.n)}</p></div>
        {hasN1 && <div><p className="text-slate-400">Chiffre d’affaires N-1</p><p className="font-mono font-bold text-sm">{fmt(ca.n1)}</p></div>}
        <div><p className="text-slate-400">Résultat net N</p><p className={cn('font-mono font-bold text-sm', data.resultat_net.n >= 0 ? 'text-emerald-600' : 'text-red-600')}>{fmt(data.resultat_net.n)}</p></div>
        {hasN1 && <div><p className="text-slate-400">Résultat net N-1</p><p className={cn('font-mono font-bold text-sm', (data.resultat_net.n1 ?? 0) >= 0 ? 'text-emerald-600' : 'text-red-600')}>{fmt(data.resultat_net.n1)}</p></div>}
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-surface-secondary text-slate-500">
              <th className="text-left px-3 py-2 w-12">Réf.</th>
              <th className="text-left px-3 py-2">Libellé (produits +, charges −)</th>
              <th className="text-right px-3 py-2">Du {fr(period.start_date)} au {fr(period.end_date)}</th>
              <th className="text-right px-3 py-2">% CA</th>
              {hasN1 && previous && <th className="text-right px-3 py-2">Du {fr(previous.start_date)} au {fr(previous.end_date)}</th>}
              {hasN1 && <th className="text-right px-3 py-2">% CA</th>}
              {hasN1 && <th className="text-right px-3 py-2">Variation</th>}
              {hasN1 && <th className="text-right px-3 py-2">%</th>}
            </tr>
          </thead>
          <tbody>
            {visible.map((l) => (
              <Fragment key={l.ref}>
                <tr className={cn('border-b border-slate-50', l.total && 'bg-emerald-50/60 font-bold text-emerald-800')}>
                  <RefCell line={l} open={!!open[l.ref]} onToggle={() => setOpen((o) => ({ ...o, [l.ref]: !o[l.ref] }))} />
                  <td className="px-3 py-2">{l.label}</td>
                  <td className="px-3 py-2 text-right font-mono whitespace-nowrap font-semibold">{fmt(l.n)}</td>
                  <td className="px-3 py-2 text-right font-mono whitespace-nowrap text-slate-500">{extraN(l.n)}</td>
                  {hasN1 && <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{fmt(l.n1 ?? 0)}</td>}
                  {hasN1 && <td className="px-3 py-2 text-right font-mono whitespace-nowrap text-slate-500">{extraN1(l.n1)}</td>}
                  {hasN1 && <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{fmt(l.n - (l.n1 ?? 0))}</td>}
                  {hasN1 && <td className="px-3 py-2 text-right font-mono whitespace-nowrap text-slate-500">{pct(l.n, l.n1 ?? 0)}</td>}
                </tr>
                {open[l.ref] && l.comptes.map((c) => (
                  <tr key={c.code} className="text-[11px] text-slate-500 bg-slate-50/50">
                    <td />
                    <td className="px-3 py-1.5 pl-6"><span className="font-mono mr-2">{c.code}</span>{c.label}</td>
                    <td className="px-3 py-1.5 text-right font-mono whitespace-nowrap">{fmt(c.n)}</td>
                    <td />
                    {hasN1 && <td className="px-3 py-1.5 text-right font-mono whitespace-nowrap">{fmt(c.n1 ?? 0)}</td>}
                    {hasN1 && <td />}
                    {hasN1 && <td className="px-3 py-1.5 text-right font-mono whitespace-nowrap">{fmt(c.n - (c.n1 ?? 0))}</td>}
                    {hasN1 && <td />}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
//  Entreprise PCG : totaux de l'état simplifié
// ══════════════════════════════════════════════════════════════
function SimpleTotals({ bilan, cr, fmt }: { bilan: BalanceResponse; cr: IncomeResponse; fmt: (v: number | null) => string }) {
  const b = bilan as any, c = cr as any;
  const rows: [string, number, number | null][] = [
    ['Total actif', b.actif?.total_actif ?? 0, b.previous?.actif?.total_actif ?? null],
    ['Total passif', b.passif?.total_passif ?? 0, b.previous?.passif?.total_passif ?? null],
    ['Total produits', c.total_produits ?? 0, c.previous?.total_produits ?? null],
    ['Total charges', c.total_charges ?? 0, c.previous?.total_charges ?? null],
    ['Résultat net', c.resultat_net ?? 0, c.previous?.resultat_net ?? null],
  ];
  return (
    <Card className="p-0 overflow-x-auto">
      <p className="text-xs text-slate-500 px-4 pt-3">La présentation par postes de la liasse est disponible pour les entreprises au plan SYSCOHADA.</p>
      <table className="w-full text-xs mt-2">
        <thead><tr className="bg-surface-secondary text-slate-500"><th className="text-left px-3 py-2" /><th className="text-right px-3 py-2">N</th><th className="text-right px-3 py-2">N-1</th></tr></thead>
        <tbody>
          {rows.map(([l, n, n1]) => (
            <tr key={l} className="border-b border-slate-50"><td className="px-3 py-2">{l}</td><td className="px-3 py-2 text-right font-mono whitespace-nowrap">{fmt(n)}</td><td className="px-3 py-2 text-right font-mono whitespace-nowrap">{fmt(n1)}</td></tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

// ══════════════════════════════════════════════════════════════
//  IMPORT D'UNE BALANCE
// ══════════════════════════════════════════════════════════════
function ImportPanel({ companyId, fiscalYears, defaultFiscalYearId, fmt, onClose, onImported }: {
  companyId: string; fiscalYears: FiscalYear[]; defaultFiscalYearId: string;
  fmt: (v: number | null) => string; onClose: () => void; onImported: (fiscalYearId: string) => void;
}) {
  const [fyId, setFyId]     = useState(defaultFiscalYearId);
  const [file, setFile]     = useState<File | null>(null);
  const [date, setDate]     = useState('');
  const [busy, setBusy]     = useState(false);
  const [error, setError]   = useState<string | null>(null);
  const [report, setReport] = useState<TrialBalanceImportReport | null>(null);

  const run = async (dryRun: boolean) => {
    if (!file || !fyId) return;
    setBusy(true); setError(null);
    try {
      const r = await statementsApi.importTrialBalance(companyId, fyId, file, { date: date || undefined, dry_run: dryRun });
      setReport(r);
      if (r.imported) onImported(fyId);
    } catch (e) {
      setError(extractApiError(e));
      setReport(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="print:hidden border-brand-navy/20">
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="font-semibold text-brand-navy text-sm flex items-center gap-2"><FileSpreadsheet className="w-4 h-4" /> Importer une balance des comptes</p>
          <p className="text-xs text-slate-400 mt-0.5 max-w-2xl">
            Balance Sage 100 (ou autre logiciel) en Excel ou CSV : colonnes compte, intitulé, débit et crédit (mouvements ou soldes).
            Elle devient une écriture de soldes validée (journal OD) à la date d’arrêté, dans l’exercice choisi. Un nouvel import remplace le précédent.
          </p>
        </div>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <div>
          <label className="label">Exercice</label>
          <select className="input" value={fyId} onChange={(e) => { setFyId(e.target.value); setReport(null); }}>
            {fiscalYears.map((f) => <option key={f.id} value={f.id} disabled={f.is_closed}>{f.label}{f.is_closed ? ' (clôturé)' : ''}</option>)}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="label">Fichier</label>
          <input type="file" accept=".xlsx,.xls,.csv,.txt" className="input" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setReport(null); }} />
        </div>
        <div>
          <label className="label">Date d’arrêté (facultatif)</label>
          <input type="date" className="input" value={date} onChange={(e) => { setDate(e.target.value); setReport(null); }} />
        </div>
      </div>
      <p className="text-[11px] text-slate-400 mt-2">
        Sans date, celle du titre de la balance (« … au 30/09/25 ») est utilisée, sinon la fin de l’exercice. Pour comparer deux années, créez l’exercice de chaque année puis importez-y sa balance.
      </p>

      <div className="flex items-center gap-2 mt-3">
        <button className="btn-secondary text-xs" disabled={!file || busy} onClick={() => run(true)}>Contrôler</button>
        <button className="btn-primary text-xs" disabled={!file || busy} onClick={() => run(false)}>
          {busy ? <Spinner size="sm" /> : <Upload className="w-3.5 h-3.5" />} Importer
        </button>
      </div>

      {error && <div className="mt-3"><ErrorMessage message={error} /></div>}
      {report && <ImportReport report={report} fmt={fmt} />}
    </Card>
  );
}

function ImportReport({ report: r, fmt }: { report: TrialBalanceImportReport; fmt: (v: number | null) => string }) {
  const ok = r.imported || (r.dry_run && !r.reason);
  return (
    <div className={cn('mt-4 rounded-xl border p-4 text-xs space-y-2',
      ok ? 'bg-emerald-50 border-emerald-100' : 'bg-amber-50 border-amber-100')}>
      <p className={cn('font-bold', ok ? 'text-emerald-700' : 'text-amber-700')}>
        {r.imported ? `Balance importée au ${fr(r.date)}`
          : r.reason ? 'Import impossible'
          : `Contrôle réussi : la balance peut être importée au ${fr(r.date)}`}
      </p>
      {r.reason && <p className="text-amber-800">{r.reason}</p>}
      <p className="text-slate-600">
        {r.accounts_read} comptes lus · {r.lines} lignes à solde non nul · soldes débiteurs {fmt(r.total_debit)} · soldes créditeurs {fmt(r.total_credit)}
        {r.ecart !== 0 && <> · écart {fmt(r.ecart)}</>} · résultat {fmt(r.resultat)}
        {r.amount_columns.length > 0 && <> · colonnes retenues : {r.amount_columns.join(', ')}</>}
      </p>
      {r.created_accounts.length > 0 && (
        <details>
          <summary className="cursor-pointer text-slate-600">{r.created_accounts.length} sous-compte(s) {r.imported ? 'créé(s)' : 'à créer'} dans le plan comptable</summary>
          <ul className="mt-1 max-h-40 overflow-auto font-mono text-[11px] text-slate-500">
            {r.created_accounts.map((a) => <li key={a.code}>{a.code} {a.label} <span className="text-slate-400">(sous {a.parent_code})</span></li>)}
          </ul>
        </details>
      )}
      {r.unrecognized.length > 0 && (
        <div>
          <p className="font-semibold text-amber-800">Comptes non reconnus ({r.unrecognized.length})</p>
          <table className="mt-1 w-full max-w-xl">
            <tbody>
              {r.unrecognized.map((u) => (
                <tr key={u.code}><td className="font-mono pr-3">{u.code}</td><td className="pr-3">{u.label}</td><td className="text-right font-mono whitespace-nowrap">{fmt(u.solde)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {r.replaced && <p className="text-slate-600">{r.imported ? 'A remplacé' : 'Remplacera'} la balance importée au {fr(r.replaced.date)}.</p>}
      {r.warnings.map((w, i) => <p key={i} className="text-amber-700">{w}</p>)}
    </div>
  );
}
