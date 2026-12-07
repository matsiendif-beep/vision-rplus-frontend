'use client';
import { useEffect, useRef, useState } from 'react';
import { Download, FileText, FileSpreadsheet, ChevronDown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { exportDocument, type ExportDocument, type ExportFormat } from '@/lib/export';
import { cn } from '@/lib/utils';

interface ExportMenuProps {
  /** Construit le document au moment de l'export (detail : avec le détail des comptes). */
  build: (options: { detail: boolean }) => ExportDocument | null;
  disabled?: boolean;
  /** Propose la case « Détail des comptes » (sinon le document est toujours complet). */
  detailOption?: boolean;
  label?: string;
}

/** Bouton « Exporter » : PDF ou Excel du document affiché. */
export default function ExportMenu({ build, disabled, detailOption, label = 'Exporter' }: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(true);
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const run = async (format: ExportFormat) => {
    const doc = build({ detail });
    if (!doc) return;
    setBusy(format);
    try {
      await exportDocument(doc, format);
      setOpen(false);
    } catch (e) {
      console.error(e);
      toast.error('L’export a échoué. Réessayez.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="relative print:hidden" ref={ref}>
      <button className="btn-secondary text-xs" onClick={() => setOpen((v) => !v)} disabled={disabled}>
        <Download className="w-3.5 h-3.5" /> {label}
        <ChevronDown className={cn('w-3 h-3 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 w-60 bg-white rounded-xl border border-slate-100 shadow-card-hover overflow-hidden">
          <button
            className="w-full flex items-center gap-3 px-4 py-3 text-left text-sm hover:bg-surface-secondary"
            onClick={() => run('pdf')} disabled={!!busy}
          >
            {busy === 'pdf' ? <Loader2 className="w-4 h-4 animate-spin text-red-500" /> : <FileText className="w-4 h-4 text-red-500" />}
            <span>
              <span className="block font-medium text-brand-navy">PDF</span>
              <span className="block text-[11px] text-slate-400">À lire, imprimer ou joindre</span>
            </span>
          </button>
          <button
            className="w-full flex items-center gap-3 px-4 py-3 text-left text-sm hover:bg-surface-secondary border-t border-slate-50"
            onClick={() => run('xlsx')} disabled={!!busy}
          >
            {busy === 'xlsx' ? <Loader2 className="w-4 h-4 animate-spin text-emerald-600" /> : <FileSpreadsheet className="w-4 h-4 text-emerald-600" />}
            <span>
              <span className="block font-medium text-brand-navy">Excel (.xlsx)</span>
              <span className="block text-[11px] text-slate-400">Chiffres modifiables, pour vos analyses</span>
            </span>
          </button>
          {detailOption && (
            <label className="flex items-center gap-2 px-4 py-2.5 text-xs text-slate-600 border-t border-slate-100 bg-surface-secondary/50 cursor-pointer">
              <input type="checkbox" checked={detail} onChange={(e) => setDetail(e.target.checked)} />
              Avec le détail des comptes
            </label>
          )}
        </div>
      )}
    </div>
  );
}
