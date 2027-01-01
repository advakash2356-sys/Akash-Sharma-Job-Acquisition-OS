// DPDP Act 2023 & DPDP Rules 2025 Consent & One-Click Withdrawal Modal.
// Native JobOS Momentum styling, bilingual (EN/HI), unbundled opt-in toggles, live DB erasure & audit log.
// Akash Sync Agent.

import React, { useState } from 'react';
import { ShieldCheck, Trash2, Download, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { Badge, Button, Dialog } from '../ui';
import {
  exportDpdpAuditJson,
  type DpdpConsentState,
  type DpdpPurpose,
} from '../../lib/dpdpConsent';
import type { CeoStrings, Lang } from '../../lib/ceoI18n';
import { ENABLE_GMAIL_SYNC } from '../../config/app';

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
    ...(ENABLE_GMAIL_SYNC ? [{ key: 'gmailSync' as DpdpPurpose, title: strings.dpdpGmailTitle, desc: strings.dpdpGmailDesc }] : []),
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
        <div className="rounded-2xl border border-primary/25 bg-accent p-4 text-sm text-foreground">
          <div className="flex items-start gap-2.5">
            <ShieldCheck size={18} className="mt-0.5 shrink-0 text-primary" />
            <div>
              <p className="font-medium text-foreground">
                {lang === 'hi' ? 'स्पष्ट, स्वैच्छिक और अलग-अलग सहमति (DPDP अधिनियम 2023 व नियम 2025)' : 'Free, Specific, Informed & Unbundled Consent (DPDP Act 2023 & Rules 2025)'}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{strings.dpdpNotice}</p>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {purposes.map((p) => {
            const active = consent.purposes[p.key].given;
            const updatedAt = consent.purposes[p.key].updatedAt;
            return (
              <label
                key={p.key}
                className="flex min-h-[56px] cursor-pointer items-start gap-3 rounded-2xl border border-border bg-card-solid p-4 hover:border-primary/60"
              >
                <input
                  type="checkbox"
                  checked={active}
                  disabled={busy}
                  onChange={(e) => void handleToggle(p.key, e.target.checked)}
                  className="mt-1 h-5 w-5 shrink-0 accent-primary cursor-pointer"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium text-foreground">{p.title}</span>
                    <Badge tone={active ? 'primary' : 'muted'}>
                      <span className="inline-flex items-center gap-1">
                        {active ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                        {active ? (lang === 'hi' ? 'सहमति दी गई' : 'Granted') : (lang === 'hi' ? 'बंद (डिफ़ॉल्ट)' : 'Off (opt-in)')}
                      </span>
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{p.desc}</p>
                  {updatedAt && (
                    <p className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground">
                      Updated: {new Date(updatedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              </label>
            );
          })}
        </div>

        <div className="rounded-2xl border border-border bg-muted p-4">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void handleWithdrawAll()}
              className="min-h-[44px] border-gold text-gold"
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
                className="min-h-[44px] border-danger text-danger"
              >
                <Trash2 size={15} /> {strings.dpdpEraseAll}
              </Button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-danger bg-card-solid px-3 py-1.5">
                <span className="text-xs font-medium text-danger">
                  {lang === 'hi' ? 'क्या आप लाइव डेटाबेस से सारा डेटा मिटाना चाहते हैं?' : 'Confirm permanent database erasure?'}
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

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h4 className="label text-muted-foreground">
              {strings.dpdpAuditTitle} ({consent.auditLog.length})
            </h4>
            <button type="button" onClick={downloadAudit} className="text-xs font-medium text-primary hover:underline cursor-pointer">
              Download Audit JSON
            </button>
          </div>
          {consent.auditLog.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-3 text-xs text-muted-foreground">
              No consent events recorded yet. Every grant, withdrawal, and erasure is logged here and signed with a UTC timestamp.
            </p>
          ) : (
            <ul className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-border bg-card-solid p-3 text-xs">
              {consent.auditLog.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5 last:border-none last:pb-0">
                  <span className="font-medium text-foreground">{e.summary}</span>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{new Date(e.at).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Dialog>
  );
}
