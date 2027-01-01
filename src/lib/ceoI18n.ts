// English + Hindi (हिन्दी) labels for CEO Brief + COO Operations & DPDP Consent.
// Accessible on low-end phones, plain language, voice-friendly. Akash Sync Agent.

export type Lang = 'en' | 'hi';

export interface CeoStrings {
  eyebrow: string;
  title: string;
  subtitle: string;
  notConnectedBadge: string;
  liveBadge: string;
  readAloud: string;
  stopReading: string;
  privacyBtn: string;
  expandCoo: string;
  collapseCoo: string;
  lastSynced: string;
  neverSynced: string;
  activateTitle: string;
  step1Profile: string;
  step2Consent: string;
  completeProfileBtn: string;
  grantConsentBtn: string;
  kpiTracked: string;
  kpiInterview: string;
  kpiResponse: string;
  kpiActionsDue: string;
  noTargetSet: string;
  noDataYet: string;
  whatRunning: string;
  howRunning: string;
  whatNeeded: string;
  stageMixTitle: string;
  trackMixTitle: string;
  sourceMixTitle: string;
  matrixTitle: string;
  quadPursue: string;
  quadQuick: string;
  quadStretch: string;
  quadWatch: string;
  coachAuditTitle: string;
  cooTitle: string;
  funnelTitle: string;
  categoryTargetTitle: string;
  weeklyTrendTitle: string;
  slicersTitle: string;
  clearFilters: string;
  actionNeededTitle: string;
  groupOwnerTodo: string;
  groupWaiting: string;
  groupUserClick: string;
  btnViewDetail: string;
  btnLogFollowUp: string;
  btnMarkResolved: string;
  drillDownTitle: string;
  addAppBtn: string;
  logTouchBtn: string;
  goalBtn: string;
  importBtn: string;
  scamShieldCta: string;
  offerShieldCta: string;
  dpdpTitle: string;
  dpdpNotice: string;
  dpdpTrackingTitle: string;
  dpdpTrackingDesc: string;
  dpdpGmailTitle: string;
  dpdpGmailDesc: string;
  dpdpMcpTitle: string;
  dpdpMcpDesc: string;
  dpdpWithdrawAll: string;
  dpdpExportJson: string;
  dpdpExportCsv: string;
  dpdpEraseAll: string;
  dpdpAuditTitle: string;
}

export const CEO_STRINGS: Record<Lang, CeoStrings> = {
  en: {
    eyebrow: 'CEO Brief + COO Operations · Free Forever',
    title: 'CEO Dashboard',
    subtitle: 'Run your job search like a CEO: 30-second brief by default, full COO operations one click away. Zero fake numbers — shows 0 until real applications are synced.',
    notConnectedBadge: 'Not Connected · Showing 0 (No Fake Data)',
    liveBadge: 'Live Database Active · DPDP Consent Granted',
    readAloud: 'Read Brief Aloud',
    stopReading: 'Stop Reading',
    privacyBtn: 'Privacy & Consent',
    expandCoo: 'Open COO Operations',
    collapseCoo: 'Hide COO Operations',
    lastSynced: 'Last synced',
    neverSynced: 'Not synced yet',
    activateTitle: 'Activate Your Live CEO + COO Dashboard in 2 Steps',
    step1Profile: '1. Complete your Profile (name/email + target role or resume)',
    step2Consent: '2. Grant explicit DPDP Consent for live database tracking',
    completeProfileBtn: 'Complete Profile',
    grantConsentBtn: 'Review & Grant DPDP Consent',
    kpiTracked: 'Tracked Applications',
    kpiInterview: 'In Interview',
    kpiResponse: 'Response Rate',
    kpiActionsDue: 'Actions Due',
    noTargetSet: 'No target set',
    noDataYet: 'No data yet',
    whatRunning: 'What is running',
    howRunning: 'How it is running',
    whatNeeded: 'What is needed',
    stageMixTitle: 'Stage Mix',
    trackMixTitle: 'Track Mix',
    sourceMixTitle: 'Source Mix',
    matrixTitle: '2×2 Fit vs Attainability Matrix',
    quadPursue: 'Pursue now',
    quadQuick: 'Quick wins',
    quadStretch: 'Stretch bets',
    quadWatch: 'Watch',
    coachAuditTitle: 'Coach Audit (Standing Risks)',
    cooTitle: 'COO Operations Layer',
    funnelTitle: 'Conversion Funnel',
    categoryTargetTitle: 'Category vs Weekly Plan',
    weeklyTrendTitle: 'Weekly Trend (Applications & Responses)',
    slicersTitle: 'Cross-Filter Slicers',
    clearFilters: 'Clear filters',
    actionNeededTitle: 'Action Needed (Day 4 & Day 10 Cadence)',
    groupOwnerTodo: '1. Agent / Owner to do',
    groupWaiting: '2. Waiting on Recruiter / HR',
    groupUserClick: '3. Your Click / Decision',
    btnViewDetail: 'View detail',
    btnLogFollowUp: 'Log follow-up as sent',
    btnMarkResolved: 'Mark resolved',
    drillDownTitle: 'Application Drill-Down Table',
    addAppBtn: '+ Add Application',
    logTouchBtn: '+ Log Referral / Touch',
    goalBtn: 'Set Goals & Floor',
    importBtn: 'Import Tracker (CSV / JSON / MD)',
    scamShieldCta: 'Scam Shield',
    offerShieldCta: 'Offer Shield',
    dpdpTitle: 'DPDP Act & Rules 2025 — Consent & Privacy Manager',
    dpdpNotice: 'Under India’s Digital Personal Data Protection Act, 2023 & Rules 2025, every purpose below is optional and opt-in only. Your data is never sold. Withdrawing consent revokes Gmail/MCP tokens immediately, and Permanent Erasure deletes all your rows from the live database.',
    dpdpTrackingTitle: 'Application Tracking & Live Database Storage',
    dpdpTrackingDesc: 'Persist your verified job applications, follow-up cadence, fit scores, and goals in the live JobOS database to compute your CEO Brief & COO Operations.',
    dpdpGmailTitle: 'Gmail Read-Only Auto-Sync',
    dpdpGmailDesc: 'Read-only access (gmail.readonly) to detect job confirmations, recruiter replies, interview invites, rejections, and agent nightly digests. Tokens stay in encrypted HttpOnly cookies and are revoked immediately on withdrawal.',
    dpdpMcpTitle: 'External Agent / MCP Connector Sync',
    dpdpMcpDesc: 'Allow authorised external AI agents (such as Claude, Cursor, or other MCP clients) with your personal Bearer token to read live dedupe keys and sync confirmed applications.',
    dpdpWithdrawAll: 'Withdraw All Consent Immediately',
    dpdpExportJson: 'Export JSON',
    dpdpExportCsv: 'Export CSV',
    dpdpEraseAll: 'Permanently Erase All DB Data',
    dpdpAuditTitle: 'Timestamped Consent Audit Log',
  },
  hi: {
    eyebrow: 'CEO ब्रीफ + COO ऑपरेशंस · हमेशा मुफ़्त',
    title: 'CEO डैशबोर्ड',
    subtitle: 'अपनी नौकरी की खोज CEO की तरह चलाएं: डिफ़ॉल्ट रूप से 30-सेकंड का ब्रीफ और एक क्लिक पर पूरा विवरण। कोई नकली डेटा नहीं — कनेक्ट होने तक 0 दिखता है।',
    notConnectedBadge: 'कनेक्ट नहीं · 0 दिखाया जा रहा है (कोई नमूना डेटा नहीं)',
    liveBadge: 'लाइव डेटाबेस सक्रिय · DPDP सहमति दी गई',
    readAloud: 'ब्रीफ सुनें',
    stopReading: 'बोलना रोकें',
    privacyBtn: 'गोपनीयता व सहमति',
    expandCoo: 'COO ऑपरेशंस खोलें',
    collapseCoo: 'COO ऑपरेशंस बंद करें',
    lastSynced: 'अंतिम सिंक',
    neverSynced: 'अभी तक सिंक नहीं हुआ',
    activateTitle: '2 चरणों में अपना लाइव CEO + COO डैशबोर्ड चालू करें',
    step1Profile: '1. अपनी प्रोफ़ाइल पूरी करें (नाम/ईमेल + लक्ष्य भूमिका या रेज़्यूमे)',
    step2Consent: '2. लाइव डेटाबेस ट्रैकिंग के लिए स्पष्ट DPDP सहमति दें',
    completeProfileBtn: 'प्रोफ़ाइल पूरी करें',
    grantConsentBtn: 'DPDP सहमति की समीक्षा करें',
    kpiTracked: 'ट्रैक किए गए आवेदन',
    kpiInterview: 'इंटरव्यू में',
    kpiResponse: 'रिस्पॉन्स दर',
    kpiActionsDue: 'लंबित कार्य',
    noTargetSet: 'कोई लक्ष्य तय नहीं',
    noDataYet: 'अभी डेटा नहीं',
    whatRunning: 'क्या चल रहा है',
    howRunning: 'कैसा चल रहा है',
    whatNeeded: 'आगे क्या ज़रूरी है',
    stageMixTitle: 'स्टेज मिश्रण',
    trackMixTitle: 'ट्रैक मिश्रण',
    sourceMixTitle: 'स्रोत मिश्रण',
    matrixTitle: '2×2 फिट बनाम प्राप्ति मैट्रिक्स',
    quadPursue: 'अभी प्राथमिकता दें',
    quadQuick: 'त्वरित जीत',
    quadStretch: 'बड़ा लक्ष्य (Stretch)',
    quadWatch: 'निगरानी रखें',
    coachAuditTitle: 'कोच ऑडिट (प्रमुख जोखिम)',
    cooTitle: 'COO ऑपरेशंस विवरण',
    funnelTitle: 'कन्वर्ज़न फ़नल',
    categoryTargetTitle: 'श्रेणी बनाम साप्ताहिक योजना',
    weeklyTrendTitle: 'साप्ताहिक रुझान (आवेदन और उत्तर)',
    slicersTitle: 'फ़िल्टर स्लाइसर्स',
    clearFilters: 'फ़िल्टर हटाएं',
    actionNeededTitle: 'आवश्यक कार्रवाई (दिन 4 और दिन 10 नियम)',
    groupOwnerTodo: '1. एजेंट / ओनर के कार्य',
    groupWaiting: '2. रिक्रूटर / HR की प्रतीक्षा',
    groupUserClick: '3. आपका क्लिक / निर्णय',
    btnViewDetail: 'विवरण देखें',
    btnLogFollowUp: 'फ़ॉलो-अप भेजा दर्ज करें',
    btnMarkResolved: 'पूर्ण चिह्नित करें',
    drillDownTitle: 'आवेदन विवरण तालिका',
    addAppBtn: '+ आवेदन जोड़ें',
    logTouchBtn: '+ रेफ़रल / संपर्क दर्ज करें',
    goalBtn: 'लक्ष्य और न्यूनतम वेतन',
    importBtn: 'ट्रैकर आयात करें (CSV / JSON / MD)',
    scamShieldCta: 'Scam Shield',
    offerShieldCta: 'Offer Shield',
    dpdpTitle: 'DPDP अधिनियम 2023 व नियम 2025 — सहमति व गोपनीयता प्रबंधक',
    dpdpNotice: 'भारत के DPDP अधिनियम 2023 व नियम 2025 के तहत नीचे दिए गए सभी विकल्प स्वैच्छिक हैं। आपका डेटा कभी नहीं बेचा जाता। सहमति वापस लेते ही टोकन रद्द हो जाते हैं और स्थायी मिटाने पर लाइव डेटाबेस से आपका सारा डेटा हट जाता है।',
    dpdpTrackingTitle: 'एप्लिकेशन ट्रैकिंग और लाइव डेटाबेस स्टोरेज',
    dpdpTrackingDesc: 'CEO ब्रीफ और COO ऑपरेशंस के लिए आपके सत्यापित आवेदन, फ़ॉलो-अप और लक्ष्य लाइव JobOS डेटाबेस में सहेजें।',
    dpdpGmailTitle: 'Gmail रीड-ओनली ऑटो-सिंक',
    dpdpGmailDesc: 'पुष्टि, रिक्रूटर उत्तर, इंटरव्यू निमंत्रण और दैनिक सार पढ़ने के लिए रीड-ओनली पहुँच (gmail.readonly)। सहमति वापस लेते ही टोकन रद्द हो जाता है।',
    dpdpMcpTitle: 'बाहरी एजेंट / MCP कनेक्टर सिंक',
    dpdpMcpDesc: 'अधिकृत AI एजेंट्स (Claude, Cursor या अन्य MCP क्लाइंट्स) को आपके निजी टोकन के साथ डुप्लिकेट जांचने और सत्यापित आवेदन सिंक करने की अनुमति दें।',
    dpdpWithdrawAll: 'सभी सहमति तुरंत वापस लें',
    dpdpExportJson: 'JSON निर्यात करें',
    dpdpExportCsv: 'CSV निर्यात करें',
    dpdpEraseAll: 'लाइव डेटाबेस से सारा डेटा मिटाएं',
    dpdpAuditTitle: 'सहमति ऑडिट लॉग (समय-मुद्रित)',
  },
};
