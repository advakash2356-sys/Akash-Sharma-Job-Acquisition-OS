// DPDP Act 2023 & DPDP Rules 2025 Consent & One-Click Withdrawal Modal.
// Bilingual (English + Hindi), unbundled opt-in toggles (never pre-checked), audit log, export & erasure.
// Akash Sync Agent.

import React, { useState } from 'react';
import { ShieldCheck, Trash2, Download, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { Dialog, Button } from '../ui';
import {
  exportDpdpAuditJson,
  type DpdpConsentState,
  type DpdpPurpose,
} from '../../lib/dpdpConsent';
import type { CeoStrings, Lang } from '../../lib/ceoI18n';

export function DpdpConsentModal({
  open,
  onClose,
  lang,
  strings,
  consent,
  onTogglePurpose,
  onWithdrawAll,
  onExportJson,
  onExportCsv,
  onEraseAll,
}: {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  strings: CeoStrings;
  consent: DpdpConsentState;
  onTogglePurpose: (purpose: DpdpPurpose, nextVal: boolean) => Promise<void> | void;
  onWithdrawAll: () => Promise<void> | void;
  onExportJson: () => void;
  onExportCsv: () => void;
  onEraseAll: () => Promise<void> | void;
}) {
  const [confirmErase, setConfirmErase] = useState(false);
  const [busy, setBusy] = useState(false);

  const downloadAudit = () => {
    const blob = new Blob([exportDpdpAuditJson(consent)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `jobos-dpdp-consent-audit-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const purposes: { key: DpdpPurpose; title: string; desc: string }[] = [
    { key: 'tracking', title: strings.dpdpTrackingTitle, desc: strings.dpdpTrackingDesc },
    { key: 'gmailSync', title: strings.dpdpGmailTitle, desc: strings.dpdpGmailDesc },
    { key: 'mcpSync', title: strings.dpdpMcpTitle, desc: strings.dpdpMcpDesc },
  ];

  const handleToggle = async (key: DpdpPurpose, nextVal: boolean) => {
    setBusy(true);
    try { await onTogglePurpose(key, nextVal); } finally { setBusy(false); }
  };

  const handleWithdrawAll = async () => {
    setBusy(true);
    try { await onWithdrawAll(); } finally { setBusy(false); }
  };

  const handleErase = async () => {
    setBusy(true);
    try {
      await onEraseAll();
      setConfirmErase(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title={strings.dpdpTitle} wide>
      <div className="space-y-5">
        <div className="rounded-xl border border-[#1D6F72]/30 bg-[#1D6F72]/5 p-4 text-sm text-slate-800 dark:text-slate-200">
          <div className="flex items-start gap-2.5">
            <ShieldCheck size={18} className="mt-0.5 shrink-0 text-[#1D6F72]" />
            <div>
              <p className="font-semibold text-[#0F1E36] dark:text-slate-100">
                {lang === 'hi' ? 'स्पष्ट, स्वैच्छिक और अलग-अलग सहमति (DPDP अधिनियम 2023 व नियम 2025)' : 'Free, Specific, Informed & Unbundled Consent (DPDP Act 2023 & Rules 2025)'}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{strings.dpdpNotice}</p>
            </div>
          </div>
        </div>

        {/* Three unbundled, opt-in-only toggles */}
        <div className="space-y-3">
          {purposes.map((p) => {
            const active = consent.purposes[p.key].given;
            const updatedAt = consent.purposes[p.key].updatedAt;
            return (
              <label
                key={p.key}
                className="flex min-h-[56px] cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3.5 hover:border-[#1D6F72]/60 dark:border-slate-700"
              >
                <input
                  type="checkbox"
                  checked={active}
                  disabled={busy}
                  onChange={(e) => void handleToggle(p.key, e.target.checked)}
                  className="mt-1 h-5 w-5 shrink-0 accent-[#1D6F72] cursor-pointer"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#0F1E36] dark:text-slate-100">{p.title}</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${active ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
                      {active ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                      {active ? (lang === 'hi' ? 'सहमति दी गई' : 'Granted') : (lang === 'hi' ? 'बंद (डिफ़ॉल्ट)' : 'Off (opt-in)')}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{p.desc}</p>
                  {updatedAt && (
                    <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                      Updated: {new Date(updatedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              </label>
            );
          })}
        </div>

        {/* One-Click Withdrawal, Export & Permanent Erasure */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void handleWithdrawAll()}
              className="min-h-[44px] border-amber-500 text-amber-800 hover:bg-amber-50 dark:text-amber-300"
            >
              <AlertTriangle size={15} /> {strings.dpdpWithdrawAll}
            </Button>
            <Button size="sm" variant="outline" onClick={onExportJson} className="min-h-[44px]">
              <Download size={15} /> {strings.dpdpExportJson}
            </Button>
            <Button size="sm" variant="outline" onClick={onExportCsv} className="min-h-[44px]">
              <Download size={15} /> {strings.dpdpExportCsv}
            </Button>
            {!confirmErase ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConfirmErase(true)}
                className="min-h-[44px] border-red-400 text-red-700 hover:bg-red-50 dark:text-red-300"
              >
                <Trash2 size={15} /> {strings.dpdpEraseAll}
              </Button>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 dark:bg-red-950/40">
                <span className="text-xs font-medium text-red-800 dark:text-red-200">
                  {lang === 'hi' ? 'क्या आप सारा डेटा स्थायी रूप से मिटाना चाहते हैं?' : 'Confirm permanent erasure?'}
                </span>
                <Button size="sm" variant="primary" disabled={busy} onClick={() => void handleErase()}>
                  {lang === 'hi' ? 'हाँ, मिटाएं' : 'Yes, Erase'}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmErase(false)}>
                  {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Timestamped Immutable Consent Audit Log */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {strings.dpdpAuditTitle} ({consent.auditLog.length})
            </h4>
            <button type="button" onClick={downloadAudit} className="text-xs font-medium text-[#1D6F72] hover:underline cursor-pointer">
              Download Audit JSON
            </button>
          </div>
          {consent.auditLog.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-700">
              No consent events recorded yet. Every grant, withdrawal, and erasure is logged here with a UTC timestamp.
            </p>
          ) : (
            <ul className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2.5 text-xs dark:border-slate-800">
              {consent.auditLog.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-1.5 last:border-none last:pb-0 dark:border-slate-800">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{e.summary}</span>
                  <span className="tabular-nums text-[11px] text-slate-500">{new Date(e.at).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Dialog>
  );
}
