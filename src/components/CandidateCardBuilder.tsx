import React, { useEffect, useState } from 'react';
import { Award, Check, Copy, Download, Link2, ShieldCheck } from 'lucide-react';
import { Badge, Button, Card, Input, Label, Select } from './ui';
import {
  decodeCandidateCardHash,
  encodeCandidateCardLink,
  formatCandidateCardText,
  renderCandidateCardPng,
  type BuyoutOption,
  type CandidateCardData,
  type NoticePeriodOption,
} from '../lib/candidateCard';
import { APP_BASE_URL } from '../config/app';
import type { Game } from '../lib/voiceGame';

const NOTICE_OPTIONS: NoticePeriodOption[] = ['Immediate', 'Serving', '30 days', '60 days', '90 days'];
const BUYOUT_OPTIONS: BuyoutOption[] = ['Yes', 'Negotiable', 'No'];

export function CandidateCardBuilder({ voiceGame }: { voiceGame?: Game }) {
  const [sharedCard, setSharedCard] = useState<CandidateCardData | null>(() =>
    typeof window !== 'undefined' ? decodeCandidateCardHash(window.location.hash) : null
  );
  const [consent, setConsent] = useState(false);
  const [roleSummary, setRoleSummary] = useState('');
  const [experienceYears, setExperienceYears] = useState('');
  const [location, setLocation] = useState('');
  const [noticePeriod, setNoticePeriod] = useState<NoticePeriodOption>('30 days');
  const [buyoutWillingness, setBuyoutWillingness] = useState<BuyoutOption>('Negotiable');
  const [expectedCtcLpa, setExpectedCtcLpa] = useState('');
  const [skills, setSkills] = useState('');
  const [copied, setCopied] = useState<'' | 'text' | 'link'>('');

  useEffect(() => {
    const onHash = () => setSharedCard(decodeCandidateCardHash(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const lastTurn = voiceGame?.history?.length ? voiceGame.history[voiceGame.history.length - 1] : undefined;
  const voiceScorePct = lastTurn ? Math.round((lastTurn.level / 10) * 100) : undefined;
  const voiceTimestamp = lastTurn ? lastTurn.date : undefined;

  const ready = consent && roleSummary.trim().length >= 3;

  const buildData = (): CandidateCardData => ({
    v: 1,
    roleSummary: roleSummary.trim(),
    experienceYears: experienceYears.trim(),
    location: location.trim(),
    noticePeriod,
    buyoutWillingness,
    expectedCtcLpa: expectedCtcLpa.trim(),
    skills: skills.trim(),
    voiceLevel: lastTurn?.level,
    voiceScorePct,
    voiceAnswersCount: voiceGame?.history?.length || 0,
    voiceTimestamp,
    generatedAt: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
  });

  const downloadPng = () => {
    if (!ready) return;
    const png = renderCandidateCardPng(buildData());
    if (!png) return;
    const a = document.createElement('a');
    a.href = png;
    a.download = 'jaos-candidate-card.png';
    a.click();
  };

  const copySummary = async () => {
    if (!ready) return;
    try {
      await navigator.clipboard.writeText(formatCandidateCardText(buildData()));
      setCopied('text');
      setTimeout(() => setCopied(''), 2500);
    } catch { /* ignore */ }
  };

  const copyShareLink = async () => {
    if (!ready) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : APP_BASE_URL;
    const link = encodeCandidateCardLink(buildData(), `${origin}/voice-practice`);
    try {
      await navigator.clipboard.writeText(link);
      setCopied('link');
      setTimeout(() => setCopied(''), 2500);
    } catch { /* ignore */ }
  };

  return (
    <div className="grid gap-4">
      {sharedCard && (
        <Card className="border-primary/40 bg-primary/5 grid gap-2" data-testid="shared-candidate-card-view">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award size={18} className="text-primary" />
              <h2 className="text-lg font-medium">Read-Only Candidate Card</h2>
            </div>
            <Badge tone="muted">Self-reported &amp; practice-based</Badge>
          </div>
          <p className="text-base font-medium text-foreground">{sharedCard.roleSummary}</p>
          <div className="grid gap-2 text-sm sm:grid-cols-3">
            <div><span className="text-xs text-muted-foreground">Notice Period</span><div className="font-medium">{sharedCard.noticePeriod} (Buyout: {sharedCard.buyoutWillingness})</div></div>
            <div><span className="text-xs text-muted-foreground">Expected CTC</span><div className="font-medium">{sharedCard.expectedCtcLpa || 'Open'}</div></div>
            <div><span className="text-xs text-muted-foreground">Voice Practice Badge</span><div className="font-medium">{sharedCard.voiceScorePct != null ? `${sharedCard.voiceScorePct}/100 (L${sharedCard.voiceLevel ?? 1}/10)` : 'Not recorded'}</div></div>
          </div>
          {sharedCard.skills && <p className="text-xs text-muted-foreground"><b>Core skills:</b> {sharedCard.skills}</p>}
          <p className="text-xs text-muted-foreground">Decoded directly from the URL fragment in your browser (never stored on JAOS servers). Self-reported &amp; practice-based — not third-party verified.</p>
        </Card>
      )}

      <Card className="grid gap-4" data-testid="candidate-card-builder">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Award size={18} className="text-primary" />
              <h2 className="text-xl font-medium">Verified Candidate Card (Browser-Only)</h2>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Generate an anonymized, recruiter-ready PNG card, plain-text summary, or read-only URL-fragment share link. Zero data is ever sent to a server.
            </p>
          </div>
          <Badge tone="muted">Self-reported &amp; practice-based</Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="cc-role">Role &amp; experience summary</Label>
            <Input id="cc-role" maxLength={140} value={roleSummary} onChange={(e) => setRoleSummary(e.target.value)} placeholder="e.g. Senior Contract Operations Lead · 9 yrs" />
          </div>
          <div>
            <Label htmlFor="cc-exp" hint="optional">Years of experience</Label>
            <Input id="cc-exp" maxLength={40} value={experienceYears} onChange={(e) => setExperienceYears(e.target.value)} placeholder="e.g. 9 years" />
          </div>
          <div>
            <Label htmlFor="cc-loc" hint="optional">City / work mode</Label>
            <Input id="cc-loc" maxLength={80} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Delhi NCR / Remote India" />
          </div>
          <div>
            <Label htmlFor="cc-ctc">Expected CTC band (LPA)</Label>
            <Input id="cc-ctc" maxLength={40} value={expectedCtcLpa} onChange={(e) => setExpectedCtcLpa(e.target.value)} placeholder="e.g. ₹18–24 LPA" />
          </div>
          <div>
            <Label htmlFor="cc-notice">Confirmed notice period</Label>
            <Select id="cc-notice" value={noticePeriod} onChange={(e) => setNoticePeriod(e.target.value as NoticePeriodOption)}>
              {NOTICE_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor="cc-buyout">Notice buyout willingness</Label>
            <Select id="cc-buyout" value={buyoutWillingness} onChange={(e) => setBuyoutWillingness(e.target.value as BuyoutOption)}>
              {BUYOUT_OPTIONS.map((b) => <option key={b} value={b}>{b}</option>)}
            </Select>
          </div>
        </div>

        <div>
          <Label htmlFor="cc-skills" hint="comma-separated, no personal identifiers">Core skills</Label>
          <Input id="cc-skills" maxLength={200} value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="e.g. SaaS Contracts, CLM, Redlining, Procurement Ops" />
        </div>

        <div className="rounded-xl border border-border bg-muted/50 p-3 text-xs text-muted-foreground">
          <div className="font-medium text-foreground">
            3-Minute Proof-of-Skill Voice Badge (Practice-Based):{' '}
            {voiceScorePct != null
              ? `${voiceScorePct}/100 (Level ${lastTurn?.level ?? 1}/10 · ${voiceGame?.history?.length ?? 0} timed answers · ${voiceTimestamp})`
              : 'Complete at least 1 timed answer above to attach a timestamped practice score.'}
          </div>
          <p className="mt-1">Honest disclosure: badges reflect self-reported profile fields and in-browser deterministic practice scores, not third-party background verification.</p>
        </div>

        <label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-xl border border-border p-3 text-xs text-foreground">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            data-testid="candidate-card-dpdp-consent"
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <span>
            <b>DPDP Opt-In Consent:</b> I choose to generate this anonymized candidate card locally in my browser. I understand it is never uploaded to JAOS servers, and if I copy a shareable link, the card fields are encoded directly inside the link&apos;s <code className="font-mono">#fragment</code>.
          </span>
        </label>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={!ready} onClick={downloadPng} data-testid="candidate-card-download-png">
            <Download size={15} /> Download PNG Card
          </Button>
          <Button size="sm" variant="outline" disabled={!ready} onClick={copySummary} data-testid="candidate-card-copy-text">
            {copied === 'text' ? <Check size={15} /> : <Copy size={15} />} {copied === 'text' ? 'Summary copied' : 'Copy Recruiter Summary'}
          </Button>
          <Button size="sm" variant="outline" disabled={!ready} onClick={copyShareLink} data-testid="candidate-card-copy-link">
            {copied === 'link' ? <Check size={15} /> : <Link2 size={15} />} {copied === 'link' ? 'Share link copied' : 'Copy Read-Only Link'}
          </Button>
        </div>

        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck size={14} className="shrink-0 text-primary" />
          100% browser-only. Nothing is saved on our server; omit your name, phone, and email to keep the card anonymized.
        </p>
      </Card>
    </div>
  );
}
