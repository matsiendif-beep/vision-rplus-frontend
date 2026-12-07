// ════════════════════════════════════════════════════════════
//  Mise en document des états : bilan, compte de résultat,
//  analyse financière (états simplifiés et postes SYSCOHADA).
// ════════════════════════════════════════════════════════════
import type {
  AccountBalance, SyscohadaBalanceSheet, SyscohadaIncomeStatement,
} from '@/types';
import type { ExportColumn, ExportDocument, ExportRow, ExportTable } from './index';

export interface DocMeta {
  company: string;
  currency?: string;
  /** « Exercice 2026 — au 30/09/2026 » */
  period: string;
  /** En-têtes de colonnes : « 30/09/2026 », « 30/09/2025 ». */
  nLabel?: string;
  n1Label?: string;
}

const variationPct = (n: number, n1: number | null) =>
  n1 === null || n1 === 0 ? null : ((n - n1) / Math.abs(n1)) * 100;

// ── États simplifiés (comptes regroupés par rubrique) ───────
type Rows = AccountBalance[] | undefined;
interface SimpleBalanceSheet {
  actif: Record<string, unknown> & { total_actif: number };
  passif: Record<string, unknown> & { total_passif: number; resultat_exercice: number };
  is_balanced?: boolean;
  ecart_bilan?: number;
}
interface SimpleIncomeStatement {
  produits: AccountBalance[];
  charges: AccountBalance[];
  total_produits: number;
  total_charges: number;
  resultat_net: number;
}

const ACTIF_SECTIONS: [string, string][] = [
  ['immobilisations', 'Actif immobilisé'],
  ['stocks', 'Stocks'],
  ['creances', 'Créances'],
  ['tresorerie', 'Trésorerie - actif'],
];
const PASSIF_SECTIONS: [string, string][] = [
  ['capitaux_propres', 'Capitaux propres'],
  ['emprunts', 'Emprunts et dettes financières'],
  ['dettes_fournisseurs', 'Dettes fournisseurs'],
  ['dettes_fiscales_sociales', 'Dettes fiscales et sociales'],
  ['autres_dettes', 'Autres dettes'],
  ['tresorerie_passif', 'Trésorerie - passif'],
];

/** Rubriques connues, puis toute autre liste de comptes renvoyée par le serveur. */
function sectionsOf(side: Record<string, unknown>, known: [string, string][]): [string, string][] {
  const extra = Object.keys(side)
    .filter((k) => Array.isArray(side[k]) && !known.some(([key]) => key === k))
    .map((k): [string, string] => [k, k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())]);
  return [...known, ...extra].filter(([k]) => Array.isArray(side[k]));
}

function amountColumns(meta: DocMeta, hasN1: boolean): ExportColumn[] {
  return hasN1
    ? [
        { header: meta.nLabel ?? 'N', kind: 'amount', width: 17 },
        { header: meta.n1Label ?? 'N-1', kind: 'amount', width: 17 },
        { header: 'Variation', kind: 'amount', width: 16 },
        { header: '%', kind: 'percent', width: 8 },
      ]
    : [{ header: meta.nLabel ?? 'Montant', kind: 'amount', width: 18 }];
}

const amounts = (n: number, n1: number | null, hasN1: boolean) =>
  hasN1 ? [n, n1 ?? 0, n - (n1 ?? 0), variationPct(n, n1 ?? 0)] : [n];

/** Comptes de N et N-1 réunis par numéro. */
function mergeAccounts(n: Rows, n1: Rows) {
  const map = new Map<string, { code: string; label: string; n: number; n1: number }>();
  for (const r of n ?? []) map.set(r.account_code, { code: r.account_code, label: r.account_label, n: r.solde, n1: 0 });
  for (const r of n1 ?? []) {
    const cur = map.get(r.account_code);
    if (cur) cur.n1 = r.solde;
    else map.set(r.account_code, { code: r.account_code, label: r.account_label, n: 0, n1: r.solde });
  }
  return [...map.values()].sort((a, b) => a.code.localeCompare(b.code));
}

function simpleSideTable(
  title: string, sheet: string, meta: DocMeta,
  sections: [string, string][], n: Record<string, unknown>, n1: Record<string, unknown> | null,
  extraRows: ExportRow[], total: [string, number, number | null],
): ExportTable {
  const hasN1 = !!n1;
  const rows: ExportRow[] = [];
  for (const [key, label] of sections) {
    const accounts = mergeAccounts(n[key] as Rows, n1?.[key] as Rows);
    if (!accounts.length) continue;
    rows.push({ cells: ['', label, ...amounts(0, null, hasN1).map(() => null)], style: 'section' });
    for (const a of accounts) rows.push({ cells: [a.code, a.label, ...amounts(a.n, hasN1 ? a.n1 : null, hasN1)] });
    const sn = accounts.reduce((s, a) => s + a.n, 0);
    const sn1 = accounts.reduce((s, a) => s + a.n1, 0);
    rows.push({ cells: ['', `Total ${label.toLowerCase()}`, ...amounts(sn, hasN1 ? sn1 : null, hasN1)], style: 'subtotal' });
  }
  rows.push(...extraRows);
  rows.push({ cells: ['', total[0], ...amounts(total[1], total[2], hasN1)], style: 'total' });
  return {
    title, sheet,
    columns: [{ header: 'Compte', width: 11 }, { header: 'Intitulé', width: 42 }, ...amountColumns(meta, hasN1)],
    rows,
  };
}

export function simpleBalanceSheetDocument(
  n: SimpleBalanceSheet, n1: SimpleBalanceSheet | null, meta: DocMeta & { resultInEquity?: boolean },
): ExportDocument {
  const hasN1 = !!n1;
  const resultat: ExportRow = {
    cells: ['', 'Résultat de l\'exercice', ...amounts(n.passif.resultat_exercice, n1?.passif.resultat_exercice ?? null, hasN1)],
    style: 'subtotal',
  };
  return {
    title: 'Bilan',
    company: meta.company, currency: meta.currency, period: meta.period, landscape: hasN1,
    summary: [
      n.is_balanced === false
        ? `Bilan déséquilibré : écart de ${n.ecart_bilan ?? 0}`
        : 'Bilan équilibré : total actif = total passif',
    ],
    tables: [
      simpleSideTable('Actif', 'Actif', meta, sectionsOf(n.actif, ACTIF_SECTIONS), n.actif, n1?.actif ?? null, [],
        ['TOTAL ACTIF', n.actif.total_actif, n1?.actif.total_actif ?? null]),
      // Sur la page Bilan, le résultat est déjà une ligne des capitaux propres
      simpleSideTable('Passif', 'Passif', meta, sectionsOf(n.passif, PASSIF_SECTIONS), n.passif, n1?.passif ?? null, meta.resultInEquity ? [] : [resultat],
        ['TOTAL PASSIF', n.passif.total_passif, n1?.passif.total_passif ?? null]),
    ],
  };
}

export function simpleIncomeStatementDocument(n: SimpleIncomeStatement, n1: SimpleIncomeStatement | null, meta: DocMeta): ExportDocument {
  const hasN1 = !!n1;
  const table = (title: string, key: 'produits' | 'charges', total: 'total_produits' | 'total_charges'): ExportTable => {
    const rows: ExportRow[] = mergeAccounts(n[key], n1?.[key])
      .map((a) => ({ cells: [a.code, a.label, ...amounts(a.n, hasN1 ? a.n1 : null, hasN1)] }));
    rows.push({ cells: ['', `Total ${title.toLowerCase()}`, ...amounts(n[total], n1?.[total] ?? null, hasN1)], style: 'total' });
    return {
      title, sheet: 'Compte de résultat',
      columns: [{ header: 'Compte', width: 11 }, { header: 'Intitulé', width: 42 }, ...amountColumns(meta, hasN1)],
      rows,
    };
  };
  const synthese: ExportTable = {
    title: 'Synthèse', sheet: 'Compte de résultat',
    columns: [{ header: '', width: 11 }, { header: '', width: 42 }, ...amountColumns(meta, hasN1)],
    rows: [
      { cells: ['', 'Total des produits', ...amounts(n.total_produits, n1?.total_produits ?? null, hasN1)] },
      { cells: ['', 'Total des charges', ...amounts(n.total_charges, n1?.total_charges ?? null, hasN1)] },
      { cells: ['', n.resultat_net >= 0 ? 'Résultat net (bénéfice)' : 'Résultat net (perte)', ...amounts(n.resultat_net, n1?.resultat_net ?? null, hasN1)], style: 'total' },
    ],
  };
  return {
    title: 'Compte de résultat',
    company: meta.company, currency: meta.currency, period: meta.period, landscape: hasN1,
    summary: [`Résultat net : ${n.resultat_net >= 0 ? 'bénéfice' : 'perte'}`],
    tables: [table('Produits', 'produits', 'total_produits'), table('Charges', 'charges', 'total_charges'), synthese],
  };
}

// ── SYSCOHADA : postes de la liasse, N et N-1 ───────────────
export function syscohadaBalanceSheetDocument(
  data: SyscohadaBalanceSheet, meta: DocMeta, hasN1: boolean, detail: boolean,
): ExportDocument {
  const actifCols: ExportColumn[] = [
    { header: 'Réf.', width: 7 }, { header: 'Actif', width: 44 },
    { header: `Brut ${meta.nLabel ?? 'N'}`, kind: 'amount', width: 16 },
    { header: 'Amort. / dépréc.', kind: 'amount', width: 16 },
    { header: `Net ${meta.nLabel ?? 'N'}`, kind: 'amount', width: 16 },
    ...(hasN1 ? [
      { header: `Net ${meta.n1Label ?? 'N-1'}`, kind: 'amount', width: 16 } as ExportColumn,
      { header: 'Variation', kind: 'amount', width: 15 } as ExportColumn,
      { header: '%', kind: 'percent', width: 8 } as ExportColumn,
    ] : []),
  ];
  const actifRows: ExportRow[] = [];
  for (const l of data.actif) {
    if (!l.total && l.n.net === 0 && l.n.brut === 0 && (!l.n1 || l.n1.net === 0)) continue;
    const n1 = l.n1?.net ?? 0;
    actifRows.push({
      cells: [l.ref, l.label, l.n.brut, l.n.amort, l.n.net, ...(hasN1 ? [n1, l.n.net - n1, variationPct(l.n.net, n1)] : [])],
      style: l.total ? 'total' : 'normal',
    });
    if (detail && !l.total) {
      for (const c of l.comptes) {
        actifRows.push({
          cells: ['', `    ${c.code}  ${c.label}`, null, null, c.n, ...(hasN1 ? [c.n1 ?? 0, c.n - (c.n1 ?? 0), null] : [])],
          style: 'detail',
        });
      }
    }
  }

  const passifCols: ExportColumn[] = [
    { header: 'Réf.', width: 7 }, { header: 'Passif', width: 44 },
    { header: `Net ${meta.nLabel ?? 'N'}`, kind: 'amount', width: 16 },
    ...(hasN1 ? [
      { header: `Net ${meta.n1Label ?? 'N-1'}`, kind: 'amount', width: 16 } as ExportColumn,
      { header: 'Variation', kind: 'amount', width: 15 } as ExportColumn,
      { header: '%', kind: 'percent', width: 8 } as ExportColumn,
    ] : []),
  ];
  const passifRows: ExportRow[] = [];
  for (const l of data.passif) {
    if (!l.total && l.n === 0 && (l.n1 ?? 0) === 0) continue;
    const n1 = l.n1 ?? 0;
    passifRows.push({
      cells: [l.ref, l.label, l.n, ...(hasN1 ? [n1, l.n - n1, variationPct(l.n, n1)] : [])],
      style: l.total ? 'total' : 'normal',
    });
    if (detail && !l.total) {
      for (const c of l.comptes) {
        passifRows.push({
          cells: ['', `    ${c.code}  ${c.label}`, c.n, ...(hasN1 ? [c.n1 ?? 0, c.n - (c.n1 ?? 0), null] : [])],
          style: 'detail',
        });
      }
    }
  }

  const notes: string[] = [];
  if (data.non_classes.length) notes.push(`Comptes non repris dans le bilan : ${data.non_classes.map((c) => c.code).join(', ')}.`);
  return {
    title: 'Bilan SYSCOHADA',
    company: meta.company, currency: meta.currency, period: meta.period, landscape: true,
    summary: [data.is_balanced ? 'Bilan équilibré : total actif = total passif' : 'Bilan déséquilibré : voir les totaux'],
    tables: [
      { title: 'Actif', sheet: 'Actif', columns: actifCols, rows: actifRows },
      { title: 'Passif', sheet: 'Passif', columns: passifCols, rows: passifRows },
    ],
    notes,
  };
}

export function syscohadaIncomeStatementDocument(
  data: SyscohadaIncomeStatement, meta: DocMeta, hasN1: boolean, detail: boolean,
): ExportDocument {
  const ca = data.chiffre_affaires;
  const ofCa = (v: number | null, base: number | null) => (v === null || !base ? null : (v / base) * 100);
  const columns: ExportColumn[] = [
    { header: 'Réf.', width: 7 }, { header: 'Libellé (produits +, charges -)', width: 46 },
    { header: meta.nLabel ?? 'N', kind: 'amount', width: 17 },
    { header: '% CA', kind: 'percent', width: 8 },
    ...(hasN1 ? [
      { header: meta.n1Label ?? 'N-1', kind: 'amount', width: 17 } as ExportColumn,
      { header: '% CA', kind: 'percent', width: 8 } as ExportColumn,
      { header: 'Variation', kind: 'amount', width: 15 } as ExportColumn,
      { header: '%', kind: 'percent', width: 8 } as ExportColumn,
    ] : []),
  ];
  const rows: ExportRow[] = [];
  for (const l of data.lines) {
    if (!l.total && l.n === 0 && (l.n1 ?? 0) === 0) continue;
    const n1 = l.n1 ?? 0;
    rows.push({
      cells: [l.ref, l.label, l.n, ofCa(l.n, ca.n), ...(hasN1 ? [n1, ofCa(l.n1, ca.n1), l.n - n1, variationPct(l.n, n1)] : [])],
      style: l.total ? 'total' : 'normal',
    });
    if (detail && !l.total) {
      for (const c of l.comptes) {
        rows.push({
          cells: ['', `    ${c.code}  ${c.label}`, c.n, null, ...(hasN1 ? [c.n1 ?? 0, null, c.n - (c.n1 ?? 0), null] : [])],
          style: 'detail',
        });
      }
    }
  }
  const notes: string[] = [];
  if (data.non_classes.length) notes.push(`Comptes non repris : ${data.non_classes.map((c) => c.code).join(', ')}.`);
  return {
    title: 'Compte de résultat SYSCOHADA',
    company: meta.company, currency: meta.currency, period: meta.period, landscape: true,
    tables: [{ sheet: 'Compte de résultat', columns, rows }],
    notes,
  };
}

// ── Analyse financière ──────────────────────────────────────
interface AnalyticsData {
  synthese: { total_produits: number; total_charges: number; resultat_net: number; tresorerie: number };
  kpis: { caf: number; tresorerie_nette: number; rentabilite_nette_pct: number; endettement: number; seuil_rentabilite: number };
  evolution?: { mois: string; produits: number; charges: number }[];
  alertes?: { severity: string; message: string }[];
}

export function analyticsDocument(data: AnalyticsData, meta: DocMeta): ExportDocument {
  const k = data.kpis, s = data.synthese;
  const tables: ExportTable[] = [
    {
      title: 'Indicateurs clés', sheet: 'Indicateurs',
      columns: [{ header: 'Indicateur', width: 28 }, { header: 'Valeur', kind: 'amount', width: 18 }, { header: 'Définition', width: 40 }],
      rows: [
        { cells: ['Résultat net', s.resultat_net, 'Produits - charges'], style: 'subtotal' },
        { cells: ['CAF', k.caf, 'Capacité d\'autofinancement'] },
        { cells: ['Trésorerie nette', k.tresorerie_nette, 'Disponibilités'] },
        { cells: ['Rentabilité nette', `${String(k.rentabilite_nette_pct).replace('.', ',')} %`, 'Résultat / chiffre d\'affaires'] },
        { cells: ['Taux d\'endettement', `${String(k.endettement).replace('.', ',')} %`, 'Dettes / actif total'] },
        { cells: ['Seuil de rentabilité', k.seuil_rentabilite, 'Chiffre d\'affaires minimum à atteindre'] },
      ],
    },
    {
      title: 'Synthèse', sheet: 'Indicateurs',
      columns: [{ header: 'Rubrique', width: 28 }, { header: 'Montant', kind: 'amount', width: 18 }, { header: '', width: 40 }],
      rows: [
        { cells: ['Produits', Math.abs(s.total_produits), ''] },
        { cells: ['Charges', s.total_charges, ''] },
        { cells: ['Trésorerie', s.tresorerie, ''] },
      ],
    },
  ];
  if (data.evolution?.length) {
    const rows: ExportRow[] = data.evolution.map((r) => ({ cells: [r.mois, r.produits, r.charges, r.produits - r.charges] }));
    const tp = data.evolution.reduce((a, r) => a + r.produits, 0);
    const tc = data.evolution.reduce((a, r) => a + r.charges, 0);
    rows.push({ cells: ['Total', tp, tc, tp - tc], style: 'total' });
    tables.push({
      title: 'Évolution mensuelle', sheet: 'Évolution mensuelle',
      columns: [
        { header: 'Mois', width: 14 }, { header: 'Produits', kind: 'amount', width: 18 },
        { header: 'Charges', kind: 'amount', width: 18 }, { header: 'Résultat', kind: 'amount', width: 18 },
      ],
      rows,
    });
  }
  if (data.alertes?.length) {
    tables.push({
      title: 'Alertes', sheet: 'Alertes',
      columns: [{ header: 'Niveau', width: 12 }, { header: 'Message', width: 80 }],
      rows: data.alertes.map((a) => ({ cells: [a.severity === 'critique' ? 'Critique' : 'Attention', a.message] })),
    });
  }
  return {
    title: 'Analyse financière',
    company: meta.company, currency: meta.currency, period: meta.period,
    tables,
  };
}

// ── Libellés de période ─────────────────────────────────────
export const frDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

/** « Exercice 2026 — du 01/01/2026 au 31/12/2026 » */
export const fiscalYearPeriod = (fy: { label: string; start_date: string; end_date: string }) =>
  `${fy.label} - du ${frDate(fy.start_date)} au ${frDate(fy.end_date)}`;
