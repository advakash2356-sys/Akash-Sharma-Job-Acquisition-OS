import { useState } from 'react';
import React from 'react';
import { Card, Input, Label, PageHeader, Textarea } from '../components/ui';
import ApiKeyCard from '../components/ApiKeyCard';
import TestModeToggle from '../components/TestModeToggle';
import PrivacyToggles from '../components/PrivacyToggles';
import AccountCard from '../components/AccountCard';
import { useApp } from '../lib/state';
import DeleteDataButton from '../components/DeleteDataButton';
import { ConsentBoxes } from '../components/ConsentBoxes';
import { getUserApiKey } from '../lib/userApiKey';

export default function SettingsPage() {
  const [showH1b, setShowH1b] = useState<boolean>(() => { try { return localStorage.getItem('jaos_show_h1b') === '1'; } catch { return false; } });
  const toggleH1b = (on: boolean) => {
    setShowH1b(on);
    try { localStorage.setItem('jaos_show_h1b', on ? '1' : '0'); } catch { /* ignore */ }
    window.dispatchEvent(new Event('jaos-pref-change'));
  };
  const { profile, setProfile, user } = useApp();
  const [advOpen, setAdvOpen] = useState<boolean>(() => Boolean(getUserApiKey()));
  return (
    <>
      <PageHeader eyebrow="Account" title="Settings" subtitle="Your free API key, your account and your preferences." />
      <div className="grid max-w-3xl gap-5">
        <Card id="delete"><h2 className="mb-2 text-3xl">Delete my data</h2><p className="mb-3 text-sm text-muted-foreground">Removes everything this app saved in this browser: resumes, jobs, API keys and preferences, for every account. You will be asked to confirm.</p><DeleteDataButton /></Card>
        <Card data-testid="settings-advanced-byok">
          <details open={advOpen} onToggle={(e) => setAdvOpen((e.currentTarget as HTMLDetailsElement).open)}>
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-lg font-medium text-foreground">
              <span>Advanced / Developer mode — Bring your own free Gemini key (Unlimited)</span>
              <span className="text-xs font-normal text-muted-foreground">{advOpen ? 'Hide' : 'Expand'}</span>
            </summary>
            <p className="mt-2 text-xs text-muted-foreground">
              Optional. All deterministic engines (Direct-ATS search, Scam Shield, Offer Shield tax/bond audit, Gov Jobs, ATS keyword match) run 100% keyless. Keys default to sessionStorage (cleared when you close the tab) unless you explicitly opt into localStorage below.
            </p>
            <div className="mt-4">
              <ApiKeyCard prominent />
            </div>
          </details>
        </Card>
        <Card data-testid="extension-export"><h2 className="mb-2 text-3xl">Autofill extension (beta)</h2>
          <div className="mb-3"><ConsentBoxes where="extension-export" /></div>
          <p className="mb-3 text-sm text-muted-foreground">Download your details as a file, then import it in the Job Acquisition OS Chrome extension. It fills forms on Workday, Greenhouse, Lever, iCIMS, Taleo, SuccessFactors and Naukri. You check every field and press Submit yourself; it never submits. Your API key is not included.</p>
          <button className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm cursor-pointer hover:bg-muted" onClick={() => { const [first, ...rest] = (profile.name || '').trim().split(/\s+/); const links = profile.links || ''; const pick = (re: RegExp) => (links.match(re) || [''])[0];
            const data = { app: 'jaos-autofill', v: 1, consent: (() => { try { const c = JSON.parse(localStorage.getItem('jaos_consent_v1') || '{}'); return { sms: c.sms || { given: false }, cv: c.cv || { given: false } }; } catch { return null; } })(), firstName: first || '', lastName: rest.join(' '), fullName: profile.name, email: profile.email, phone: profile.phone, location: profile.location, headline: profile.headline, linkedin: pick(/https?:\/\/[^\s,]*linkedin\.com[^\s,]*/i), github: pick(/https?:\/\/[^\s,]*github\.com[^\s,]*/i), website: pick(/https?:\/\/(?![^\s,]*(linkedin|github)\.com)[^\s,]+/i), skills: profile.skills || '', summary: profile.experience || '', expectedCtc: profile.minCtc || '', noticePeriod: profile.noticePeriod || '', education: ((profile.resumeText || '').match(/(?:^|\n)\s*education\s*:?\s*\n+\s*([^\n]{3,140})/i) || ['', ''])[1].trim() };
            const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = 'jaos-autofill-profile.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }}>Download profile for the extension</button>
        </Card>
        <AccountCard user={user} />
        <Card>
          <h2 className="mb-3 text-3xl">Preferences</h2>
          <TestModeToggle />
          <PrivacyToggles />
          <div className="mb-4 max-w-[180px]"><Label htmlFor="dt">Daily application target</Label><Input id="dt" inputMode="numeric" value={profile.dailyTarget} onChange={(e) => setProfile({ ...profile, dailyTarget: e.target.value.replace(/\D/g, '') })} /></div>
          <Label htmlFor="ai" hint="optional, added to every AI request">AI instructions</Label>
          <Textarea id="ai" rows={4} value={profile.aiInstructions} onChange={(e) => setProfile({ ...profile, aiInstructions: e.target.value })} placeholder="e.g. Keep a warm, direct tone. Never mention my current employer in outreach." />
        </Card>
      </div>
          <Card className="mt-5 grid gap-2" data-testid="settings-sidebar-prefs">
        <h2 className="text-lg font-medium">Optional sidebar modules</h2>
        <label className="flex min-h-11 items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" className="h-4 w-4 shrink-0" checked={showH1b} onChange={(e) => toggleH1b(e.target.checked)} data-testid="toggle-h1b-sidebar" />
          <span>Show H-1B 60-day sprint tool in the sidebar</span>
        </label>
        <p className="text-xs text-muted-foreground">Hidden by default to keep navigation focused. Saved only in this browser.</p>
      </Card>
    </>
  );
}
