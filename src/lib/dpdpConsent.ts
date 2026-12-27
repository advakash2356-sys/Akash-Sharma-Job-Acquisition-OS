// DPDP Act 2023 & DPDP Rules 2025 Consent & One-Click Withdrawal Manager for JobOS Dashboard.
// All 3 purposes are strictly unbundled and OPT-IN ONLY (false by default; never pre-checked).
// Akash Sync Agent.

export type DpdpPurpose = 'tracking' | 'gmailSync' | 'mcpSync';
export const DPDP_PURPOSES: DpdpPurpose[] = ['tracking', 'gmailSync', 'mcpSync'];
export const DPDP_POLICY_VERSION = 'DPDP-2025-v1.0';
export const DPDP_STORAGE_KEY = 'jaos_dpdp_dashboard_consent_v1';

export interface DpdpAuditEntry {
  id: string;
  purpose: DpdpPurpose | 'all';
  action: 'given' | 'withdrawn' | 'erased';
  at: string;
  policyVersion: string;
  summary: string;
}

export interface DpdpConsentState {
  purposes: Record<DpdpPurpose, { given: boolean; updatedAt?: string }>;
  policyVersion: string;
  auditLog: DpdpAuditEntry[];
}

export const INITIAL_DPDP_CONSENT: DpdpConsentState = {
  purposes: {
    tracking: { given: false },
    gmailSync: { given: false },
    mcpSync: { given: false },
  },
  policyVersion: DPDP_POLICY_VERSION,
  auditLog: [],
};

function makeAuditId(): string {
  return `dpdp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function setPurposeConsent(
  state: DpdpConsentState,
  purpose: DpdpPurpose,
  given: boolean,
  nowIso = new Date().toISOString(),
): DpdpConsentState {
  if (state.purposes[purpose].given === given) return state;
  const labels: Record<DpdpPurpose, string> = {
    tracking: 'Application Tracking & CEO/COO Dashboard',
    gmailSync: 'Gmail Read-Only Auto-Sync',
    mcpSync: 'External Agent / MCP Connector Sync',
  };
  const entry: DpdpAuditEntry = {
    id: makeAuditId(),
    purpose,
    action: given ? 'given' : 'withdrawn',
    at: nowIso,
    policyVersion: DPDP_POLICY_VERSION,
    summary: `${given ? 'Granted' : 'Withdrawn'} consent for ${labels[purpose]}`,
  };
  return {
    ...state,
    policyVersion: DPDP_POLICY_VERSION,
    purposes: {
      ...state.purposes,
      [purpose]: { given, updatedAt: nowIso },
    },
    auditLog: [entry, ...state.auditLog],
  };
}

export function withdrawPurpose(
  state: DpdpConsentState,
  purpose: DpdpPurpose,
  nowIso = new Date().toISOString(),
): DpdpConsentState {
  return setPurposeConsent(state, purpose, false, nowIso);
}

export function withdrawAllConsents(
  state: DpdpConsentState,
  nowIso = new Date().toISOString(),
): DpdpConsentState {
  const entry: DpdpAuditEntry = {
    id: makeAuditId(),
    purpose: 'all',
    action: 'withdrawn',
    at: nowIso,
    policyVersion: DPDP_POLICY_VERSION,
    summary: 'Withdrew ALL dashboard, Gmail sync, and MCP connector consents',
  };
  return {
    ...state,
    policyVersion: DPDP_POLICY_VERSION,
    purposes: {
      tracking: { given: false, updatedAt: nowIso },
      gmailSync: { given: false, updatedAt: nowIso },
      mcpSync: { given: false, updatedAt: nowIso },
    },
    auditLog: [entry, ...state.auditLog],
  };
}

export function recordErasure(
  state: DpdpConsentState,
  nowIso = new Date().toISOString(),
): DpdpConsentState {
  const withdrawn = withdrawAllConsents(state, nowIso);
  const entry: DpdpAuditEntry = {
    id: makeAuditId(),
    purpose: 'all',
    action: 'erased',
    at: nowIso,
    policyVersion: DPDP_POLICY_VERSION,
    summary: 'Permanently erased all personal dashboard tracker data and revoked sync tokens',
  };
  return {
    ...withdrawn,
    auditLog: [entry, ...withdrawn.auditLog],
  };
}

export function loadDpdpConsent(): DpdpConsentState {
  try {
    const raw = localStorage.getItem(DPDP_STORAGE_KEY);
    if (!raw) return INITIAL_DPDP_CONSENT;
    const parsed = JSON.parse(raw);
    return {
      policyVersion: parsed.policyVersion || DPDP_POLICY_VERSION,
      purposes: {
        tracking: { given: Boolean(parsed.purposes?.tracking?.given), updatedAt: parsed.purposes?.tracking?.updatedAt },
        gmailSync: { given: Boolean(parsed.purposes?.gmailSync?.given), updatedAt: parsed.purposes?.gmailSync?.updatedAt },
        mcpSync: { given: Boolean(parsed.purposes?.mcpSync?.given), updatedAt: parsed.purposes?.mcpSync?.updatedAt },
      },
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
    };
  } catch {
    return INITIAL_DPDP_CONSENT;
  }
}

export function saveDpdpConsent(state: DpdpConsentState): void {
  try {
    localStorage.setItem(DPDP_STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new Event(DPDP_STORAGE_KEY));
  } catch {
    // storage blocked
  }
}

export function exportDpdpAuditJson(state: DpdpConsentState): string {
  return JSON.stringify({
    app: 'Job Acquisition OS',
    framework: 'Digital Personal Data Protection Act, 2023 & DPDP Rules, 2025 (India)',
    exportedAt: new Date().toISOString(),
    ...state,
  }, null, 2);
}

/** Checks whether the user has filled enough profile details to unlock their live personal dashboard. */
export function isProfileReadyForDashboard(profile: { name?: string; email?: string; targetRoles?: string; headline?: string; resumeText?: string }): boolean {
  const hasIdentity = Boolean((profile.name || '').trim() || (profile.email || '').trim());
  const hasCareer = Boolean((profile.targetRoles || '').trim() || (profile.headline || '').trim() || (profile.resumeText || '').trim());
  return hasIdentity && hasCareer;
}
