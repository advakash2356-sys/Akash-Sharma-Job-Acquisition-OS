import { Sparkles } from 'lucide-react';
import { cn } from '../lib/utils';

export const EARLY_ACCESS = "100% free for job seekers. Scam Shield, Offer Shield, Government Jobs, and the core workspace are free to use — funded by optional add-ons and verified employer tools.";

export default function EarlyAccessNote({ className }: { className?: string }) {
  return (
    <p role="note" data-testid="early-access" className={cn('flex items-start gap-2 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm', className)}>
      <Sparkles size={16} className="mt-0.5 shrink-0 text-primary" /><span>{EARLY_ACCESS}</span>
    </p>
  );
}
