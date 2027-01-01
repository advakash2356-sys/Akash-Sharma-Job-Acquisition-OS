import { Card, PageHeader } from '../components/ui';
import { COPYRIGHT, CREDIT, OWNER_EMAIL } from '../lib/brand';
import { POLICY_VERSION } from '../config/app';

export default function RefundPolicy() {
  return (
    <>
      <PageHeader
        eyebrow="Policy"
        title="Refund policy"
        subtitle="Core Job Acquisition OS tools are 100% free for job seekers. This policy covers optional future paid add-ons and B2B employer pilots."
      />
      <div className="grid gap-4">
        <Card>
          <h2 className="mb-2 text-xl font-medium">1. Core platform is 100% free for job seekers</h2>
          <p className="text-sm text-muted-foreground">
            Scam Shield, Offer Shield, Government Jobs, Voice Practice, and the core job-search workspace are free to use with no subscription required.
          </p>
        </Card>
        <Card>
          <h2 className="mb-2 text-xl font-medium">2. 7-day refund policy for optional paid add-ons</h2>
          <p className="text-sm text-muted-foreground">
            If you purchase any optional one-time paid add-on (such as a tailored negotiation script pack or resume rescue pack), you are eligible for a full 100% refund within <b>7 calendar days</b> of payment in the event of:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>A duplicate or accidental double charge.</li>
            <li>Verified non-delivery or technical failure to deliver the purchased digital report/pack.</li>
          </ul>
          <p className="mt-2 text-sm text-muted-foreground">
            To request a refund, {OWNER_EMAIL ? <>email <a className="text-primary underline" href={`mailto:${OWNER_EMAIL}?subject=Refund%20Request%20-%20Job%20Acquisition%20OS`}>{OWNER_EMAIL}</a></> : <>submit a request via our <a className="text-primary underline" href="/contact">Contact page</a></>} with your payment receipt ID and date. Approved refunds are processed back to the original payment method within 5–7 business days.
          </p>
        </Card>
        <Card>
          <h2 className="mb-2 text-xl font-medium">3. B2B employer hiring pilots</h2>
          <p className="text-sm text-muted-foreground">
            Employer talent-pool pilots and verified direct-hire slots are governed by written pilot terms agreed prior to onboarding (milestone-based invoicing, with double-opt-in candidate verification). Unused prepaid pilot credits may be refunded or rolled over as specified in the pilot order.
          </p>
        </Card>
        <p className="text-xs text-muted-foreground">Policy version: {POLICY_VERSION} · {CREDIT} · {COPYRIGHT}</p>
      </div>
    </>
  );
}
