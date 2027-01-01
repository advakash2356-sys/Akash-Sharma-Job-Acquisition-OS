import { Card, PageHeader } from '../components/ui';
import { COPYRIGHT, CREDIT, OWNER_EMAIL, REPO } from '../lib/brand';
import { POLICY_VERSION } from '../config/app';

export default function Contact() {
  return (
    <>
      <PageHeader
        eyebrow="Support & Compliance"
        title="Contact & Grievance Officer"
        subtitle="Reach Job Acquisition OS / Akash Sync Agent for product support, privacy rights, security reports, or content takedown requests."
      />
      <div className="grid gap-4">
        <Card>
          <h2 className="mb-2 text-xl font-medium">General support & product inquiries</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li><b>Brand / Operator:</b> Job Acquisition OS · Akash Sync Agent</li>
            <li><b>Support:</b> {OWNER_EMAIL ? <a className="text-primary underline" href={`mailto:${OWNER_EMAIL}?subject=Job%20Acquisition%20OS%20Support`}>{OWNER_EMAIL}</a> : <a className="text-primary underline" href="/feedback">Submit a support message via /feedback</a>}</li>
            <li><b>Response SLA:</b> Within <b>48 hours</b> on business days (IST).</li>
            <li><b>Public issue tracker:</b> <a className="text-primary underline" href={`https://github.com/${REPO}/issues`} target="_blank" rel="noreferrer">github.com/{REPO}/issues</a></li>
          </ul>
        </Card>
        <Card>
          <h2 className="mb-2 text-xl font-medium">Grievance Officer (India DPDP Act, 2023 & GDPR)</h2>
          <p className="text-sm text-muted-foreground">
            For data access, correction, consent withdrawal, erasure requests, or privacy complaints under India's Digital Personal Data Protection Act, 2023 and GDPR:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li><b>Grievance Officer:</b> Akash Sharma, Akash Sync Agent</li>
            <li><b>Grievance Contact:</b> {OWNER_EMAIL ? <a className="text-primary underline" href={`mailto:${OWNER_EMAIL}?subject=DPDP%20Grievance%20-%20Job%20Acquisition%20OS`}>{OWNER_EMAIL}</a> : <a className="text-primary underline" href="/feedback">Submit a DPDP grievance via /feedback</a>}</li>
            <li><b>Acknowledgement SLA:</b> Within 48 hours; resolution within statutory timelines.</li>
            <li><b>Jurisdiction:</b> Delhi NCR / India (courts at New Delhi, subject to applicable consumer and data-protection law).</li>
          </ul>
        </Card>
        <Card id="takedown">
          <h2 className="mb-2 text-xl font-medium">Report an issue / Request takedown</h2>
          <p className="text-sm text-muted-foreground">
            If you believe any public comment, aggregated job notice, or listing contains accidental personal information, an error, or should be removed, email{' '}
            {OWNER_EMAIL ? <a className="text-primary underline" href={`mailto:${OWNER_EMAIL}?subject=Takedown%20Request%20-%20Job%20Acquisition%20OS`}>{OWNER_EMAIL}</a> : <a className="text-primary underline" href="/feedback">our feedback &amp; takedown form</a>}{' '}
            with the page URL and details. Verified takedown and PII-removal requests are prioritized within 48 hours.
          </p>
        </Card>
        <p className="text-xs text-muted-foreground">Policy version: {POLICY_VERSION} · {CREDIT} · {COPYRIGHT}</p>
      </div>
    </>
  );
}
