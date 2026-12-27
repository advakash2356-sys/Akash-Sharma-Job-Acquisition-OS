// English + Hindi (हिन्दी) labels for CEO Brief + COO Operations & DPDP Consent.
// Accessible on low-end phones, plain language, voice-friendly. Akash Sync Agent.

export type Lang = 'en' | 'hi';

export interface CeoStrings {
  eyebrow: string;
  title: string;
  subtitle: string;
  sampleBadge: string;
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
    title: 'Job Search Command',
    subtitle: 'Run your job search like a CEO: 30-second brief by default, full COO operations one click away. No data sold, ever.',
    sampleBadge: 'Sample Preview Data — Not Your Live Data',
    liveBadge: 'Live Personal Dashboard (DPDP Consent Active)',
    readAloud: 'Read CEO Brief Aloud',
    stopReading: 'Stop Reading',
    privacyBtn: 'Privacy & Withdraw Consent',
    expandCoo: 'Open COO Operations',
    collapseCoo: 'Hide COO Operations',
    lastSynced: 'Last synced',
    neverSynced: 'Not synced yet',
    activateTitle: 'Unlock Your Live CEO + COO Dashboard in 2 Steps',
    step1Profile: '1. Complete your Profile (name/email + target role or resume)',
    step2Consent: '2. Grant explicit DPDP Consent for Application Tracking',
    completeProfileBtn: 'Complete Profile',
    grantConsentBtn: 'Review & Grant DPDP Consent',
    kpiTracked: 'Tracked Applications',
    kpiInterview: 'In Interview',
    kpiResponse: 'Response Rate',
    kpiActionsDue: 'Actions Due',
    noTargetSet: 'No target set',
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
    scamShieldCta: 'Verify with Scam Shield',
    offerShieldCta: 'Check Offer Shield',
    dpdpTitle: 'DPDP Act & Rules 2025 — Consent & Privacy Manager',
    dpdpNotice: 'Under India’s Digital Personal Data Protection Act, 2023 & Rules 2025, every purpose below is optional and opt-in only. Your data is never sold. You may withdraw consent, export your data, or permanently erase everything in one click.',
    dpdpTrackingTitle: 'Application Tracking & CEO/COO Dashboard',
    dpdpTrackingDesc: 'Store your job applications, follow-up cadence, fit scores, and goals in your browser workspace to compute your CEO Brief & COO Operations.',
    dpdpGmailTitle: 'Gmail Read-Only Auto-Sync',
    dpdpGmailDesc: 'Read-only access (gmail.readonly) to detect job confirmations, recruiter replies, interview invites, rejections, and agent nightly digests. Tokens are stored in encrypted HttpOnly cookies and revoked immediately on withdrawal.',
    dpdpMcpTitle: 'External Agent / MCP Connector Sync',
    dpdpMcpDesc: 'Allow authorised external AI agents (such as Grok or Eevee) with your personal Bearer token to read dedupe keys and sync confirmed applications.',
    dpdpWithdrawAll: 'Withdraw All Consent Immediately',
    dpdpExportJson: 'Export JSON',
    dpdpExportCsv: 'Export CSV',
    dpdpEraseAll: 'Permanently Erase All Data',
    dpdpAuditTitle: 'Timestamped Consent Audit Log',
  },
  hi: {
    eyebrow: 'CEO ब्रीफ + COO ऑपरेशंस · हमेशा मुफ़्त',
    title: 'जॉब सर्च कमांड डैशबोर्ड',
    subtitle: 'अपनी नौकरी की खोज CEO की तरह चलाएं: 30-सेकंड का संक्षिप्त ब्रीफ डिफ़ॉल्ट रूप से, और पूरा विवरण एक क्लिक पर। डेटा कभी नहीं बेचा जाता।',
    sampleBadge: 'नमूना डेटा (Sample Preview) — यह आपका लाइव डेटा नहीं है',
    liveBadge: 'लाइव पर्सनल डैशबोर्ड (DPDP सहमति सक्रिय)',
    readAloud: 'CEO ब्रीफ सुनें (आवाज़)',
    stopReading: 'बोलना रोकें',
    privacyBtn: 'गोपनीयता और सहमति वापस लें',
    expandCoo: 'COO ऑपरेशंस खोलें',
    collapseCoo: 'COO ऑपरेशंस बंद करें',
    lastSynced: 'अंतिम सिंक',
    neverSynced: 'अभी तक सिंक नहीं हुआ',
    activateTitle: '2 चरणों में अपना लाइव CEO + COO डैशबोर्ड चालू करें',
    step1Profile: '1. अपनी प्रोफ़ाइल पूरी करें (नाम/ईमेल + लक्ष्य भूमिका या रेज़्यूमे)',
    step2Consent: '2. एप्लिकेशन ट्रैकिंग के लिए स्पष्ट DPDP सहमति दें',
    completeProfileBtn: 'प्रोफ़ाइल पूरी करें',
    grantConsentBtn: 'DPDP सहमति की समीक्षा करें और दें',
    kpiTracked: 'ट्रैक किए गए आवेदन',
    kpiInterview: 'इंटरव्यू में',
    kpiResponse: 'रिस्पॉन्स दर',
    kpiActionsDue: 'लंबित कार्य',
    noTargetSet: 'कोई लक्ष्य तय नहीं',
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
    scamShieldCta: 'Scam Shield से जांचें',
    offerShieldCta: 'Offer Shield जांचें',
    dpdpTitle: 'DPDP अधिनियम 2023 व नियम 2025 — सहमति व गोपनीयता प्रबंधक',
    dpdpNotice: 'भारत के डिजिटल पर्सनल डेटा प्रोटेक्शन अधिनियम 2023 व नियम 2025 के तहत नीचे दिए गए सभी विकल्प स्वैच्छिक (opt-in) हैं। आपका डेटा कभी नहीं बेचा जाता। आप एक क्लिक में सहमति वापस ले सकते हैं, डेटा निर्यात कर सकते हैं या स्थायी रूप से मिटा सकते हैं।',
    dpdpTrackingTitle: 'एप्लिकेशन ट्रैकिंग और CEO/COO डैशबोर्ड',
    dpdpTrackingDesc: 'CEO ब्रीफ और COO ऑपरेशंस तैयार करने के लिए आपके आवेदन, फ़ॉलो-अप और लक्ष्य आपके ब्राउज़र में सहेजें।',
    dpdpGmailTitle: 'Gmail रीड-ओनली ऑटो-सिंक',
    dpdpGmailDesc: 'आवेदन पुष्टि, रिक्रूटर उत्तर, इंटरव्यू निमंत्रण, अस्वीकृति और दैनिक सार पढ़ने के लिए रीड-ओनली पहुँच (gmail.readonly)। सहमति वापस लेते ही टोकन तुरंत रद्द हो जाता है।',
    dpdpMcpTitle: 'बाहरी एजेंट / MCP कनेक्टर सिंक',
    dpdpMcpDesc: 'अधिकृत AI एजेंट्स (जैसे Grok या Eevee) को आपके निजी टोकन के साथ डुप्लिकेट जांचने और पुष्टि किए गए आवेदन सिंक करने की अनुमति दें।',
    dpdpWithdrawAll: 'सभी सहमति तुरंत वापस लें',
    dpdpExportJson: 'JSON निर्यात करें',
    dpdpExportCsv: 'CSV निर्यात करें',
    dpdpEraseAll: 'सारा डेटा स्थायी रूप से मिटाएं',
    dpdpAuditTitle: 'सहमति ऑडिट लॉग (समय-मुद्रित)',
  },
};
