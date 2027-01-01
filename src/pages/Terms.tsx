import { SUPPORT_EMAIL } from '../config/app';
import EarlyAccessNote from '../components/EarlyAccessNote';
import { Card, PageHeader } from '../components/ui';
import { COPYRIGHT } from '../lib/brand';

const S = ({ t, children }: { t: string; children: React.ReactNode }) => <Card><h2 className="mb-2 text-xl font-medium">{t}</h2><div className="grid gap-2 text-sm">{children}</div></Card>;

export default function Terms() {
  return (
    <>
      <PageHeader eyebrow="Plain language" title="Terms of use" subtitle="Short and honest. Last updated 23 October 2026." />
      <EarlyAccessNote className="mb-5" />
      <div className="grid gap-5">
        <S t="Price">
          <p>Job Acquisition OS is free during early access. Paid plans may be introduced later; we'll give advance notice and no one is charged without opting in. Your own Gemini key is billed (if at all) by Google under your own Google account, not by us.</p>
        </S>
        <S t="Billing promise for any future paid plan">
          <ul className="list-disc pl-5" data-testid="billing-promise">
            <li>One plan, one price. No add-ons billed separately.</li>
            <li>One cancel button in Settings that stops every charge at once.</li>
            <li>An email reminder at least 3 days before any renewal.</li>
            <li>The refund rule is written on the pricing page before you pay.</li>
            <li>Nobody is charged without opting in.</li>
          </ul>
        </S>
        <S t="Age">
          <p data-testid="age-18">18+ only. You must be 18 or older to use Job Acquisition OS.</p>
        </S>
        <S t="What this is">
          <p>Job Acquisition OS is a free tool to organise your job search. It is provided as is, without any warranty. It does not apply for jobs or send emails for you: you review and send everything yourself.</p>
        </S>
        <S t="Who can use the AI features">
          <p>The AI features use Google's Gemini API with your own key, so Google's <a className="underline text-primary" href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">Gemini API Additional Terms</a> apply to you. Google requires you to be <b>18 or older</b> to use the API.</p>
          <p>On Google's free tier, Google may use what you send (resume text, job descriptions, prompts) to improve its products, and human reviewers may read it. Do not send anything you would not want Google to process.</p>
          <p>Google's terms say that if you are in the <b>European Economic Area, Switzerland or the UK</b>, you may only use paid-tier (billing-enabled) API services. If that applies to you, use a paid key or do not use the AI features. Everything else in the app works without AI.</p>
        </S>
        <S t="Jobs and AI output">
          <p>Job postings come from third-party sources with their original links: FreeHire (public API), SarkariMap (public RSS, an aggregator used only as a fallback) and official government sites read by our server in Mumbai once a day and whenever its cached copy is more than 30 minutes old (UPSC, SSC, IBPS, RRB, NTA, National Career Service, Employment News, District Court S3WaaS pages, High Courts, Ministry of Law and Justice, NTPC, ONGC, POWERGRID, AIIMS, IIT, NIT and ISRO pages, where reachable; the Government Jobs page lists which ones answered on each run), plus employers' own public job-board feeds (Greenhouse, Lever, Ashby, Workday, SmartRecruiters, Workable, and schema.org job data on career pages where robots.txt allows) for the "Direct employer jobs" list (collected once a day by our server in Mumbai and stored in Vercel Blob, Vercel's file store, as public files), plus Bing News RSS search results, of which we keep only links that land on an official government domain. Notices we found only on an aggregator, with no official link, are listed separately as "Unverified" with a link to search the official site. They can be out of date or wrong: check the employer's or official page before you apply. AI-written text can contain mistakes; the Fact check helps, but you are responsible for what you send.</p>
        </S>
        <S t="Candidate Cards &amp; Employer Pilots">
          <p>Verified Candidate Cards generated in your browser reflect self-reported details (role, notice period, expected CTC) and in-browser deterministic practice scores — they are not third-party background checks or employment verifications. Employer pilot tiers shown on /employers are optional pilot offers with no online payment collected on this site.</p>
        </S>
        <S t="Your data">
          <p>Your resume, jobs and API key stay in your browser's local storage; sign-in and feedback details go to the owner's private Google Sheet. See <a className="underline text-primary" href="/privacy">Privacy & security</a> for exactly what goes where.</p>
        </S>
        <S t="Fair use">
          <p>Do not use the app to spam employers, scrape sites, or break any law or platform terms. The job search has a rate limit to keep it fair.</p>
        </S>
        <S t="Contact, governing law and jurisdiction">
          <p>Questions about these terms: {SUPPORT_EMAIL ? <a className="underline text-primary" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> : <a className="underline text-primary" href="/contact">Contact us</a>}. These terms are governed by the laws of India, and the courts of India have jurisdiction over any dispute about them.</p>
        </S>
        <S t="Name and logo">
          <p>The code is MIT licensed. The name "Akash Sync Agent", the Job Acquisition OS branding (design concept "Momentum") and the logo are not licensed for reuse. {COPYRIGHT}.</p>
        </S>
      </div>
    </>
  );
}
