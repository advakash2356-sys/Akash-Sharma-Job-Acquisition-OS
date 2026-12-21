import { Card, PageHeader } from '../components/ui';
import { COPYRIGHT, CREDIT, REPO } from '../lib/brand';
import { GOODWILL_COPY } from '../config/app';

export default function About() {
  return (
    <>
      <PageHeader eyebrow="Credits" title="About Job Acquisition OS" subtitle={`${CREDIT}. A free job search workspace; your resume and jobs are saved in your browser.`} />
      <div className="grid gap-5">
        <Card><h2 className="mb-2 text-xl font-medium">Who made it</h2>
          <p className="text-sm">Job Acquisition OS is designed and built by <b>Akash Sync Agent</b>. {COPYRIGHT}.</p><p className="mt-2 text-sm text-muted-foreground">{GOODWILL_COPY}</p></Card>
        <Card><h2 className="mb-2 text-xl font-medium">Licence, in plain words</h2>
          <p className="text-sm">The source code is open under the MIT licence (<a className="underline text-primary" href={`https://github.com/${REPO}`} target="_blank" rel="noreferrer">GitHub</a>). MIT lets anyone use, copy, change and even sell the code, as long as they keep the copyright and licence notice. It does not give anyone the right to use the name "Akash Sync Agent", the Job Acquisition OS branding (design concept "Momentum") or the logo: those are not licensed for reuse.</p></Card>
        <Card><h2 className="mb-2 text-xl font-medium">Built with</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>Jobs: <a className="underline" href="https://github.com/strelov1/freehire" target="_blank" rel="noreferrer">FreeHire</a> (MIT) open job search API, plus the public Himalayas and Remote OK job feeds and SarkariMap's government-notice RSS feed. Each job links to its original posting.</li>
            <li>AI: Google Gemini API, with your own free key.</li>
            <li>Reading files: pdf.js (Apache-2.0) and mammoth (BSD-2). Exports: jsPDF (MIT) and docx (MIT).</li>
            <li>Resume format: <a className="underline" href="https://github.com/jsonresume/resume-schema" target="_blank" rel="noreferrer">JSON Resume schema</a> (MIT), ATS layout adapted from <a className="underline" href="https://github.com/rendercv/rendercv" target="_blank" rel="noreferrer">RenderCV</a> (MIT) and <a className="underline" href="https://github.com/rbardini/jsonresume-theme-even" target="_blank" rel="noreferrer">jsonresume-theme-even</a> (MIT). Full notices: <a className="underline" href="https://github.com/advakash2356-sys/Akash-Sharma-Job-Acquisition-OS/blob/main/THIRD_PARTY_NOTICES.md" target="_blank" rel="noreferrer" data-testid="third-party-link">THIRD_PARTY_NOTICES.md</a> in the repository.</li>
            <li>Interface: React (MIT), Tailwind CSS (MIT), lucide icons (ISC).</li>
            <li>Fonts (self-hosted, SIL Open Font License 1.1): <a className="underline" href="https://github.com/undercasetype/Fraunces" target="_blank" rel="noreferrer">Fraunces</a>, <a className="underline" href="https://github.com/vercel/geist-font" target="_blank" rel="noreferrer">Geist and Geist Mono</a>, <a className="underline" href="https://github.com/Instrument/instrument-serif" target="_blank" rel="noreferrer">Instrument Serif</a>. Smooth scrolling: Lenis (MIT).</li>
          </ul></Card>
      </div>
    </>
  );
}
