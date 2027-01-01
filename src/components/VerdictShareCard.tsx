import React, { useEffect, useRef, useState } from 'react';
import { Check, Download, Share2 } from 'lucide-react';
import { Button } from './ui';
import {
  buildLinkedInShareUrl,
  buildVerdictShareText,
  buildWhatsAppShareUrl,
  drawVerdictCardOnCanvas,
  renderVerdictCardPng,
  type VerdictCardInput,
} from '../lib/verdictCard';
import { track } from '../lib/analytics';

export function VerdictShareCard({ input }: { input: VerdictCardInput }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (canvasRef.current) drawVerdictCardOnCanvas(canvasRef.current, input);
  }, [input]);

  const filename = input.kind === 'scam' ? 'jaos-scam-shield-verdict.png' : 'jaos-offer-shield-verdict.png';

  const onDownload = () => {
    const png = renderVerdictCardPng(input);
    if (!png) return;
    track('share');
    const a = document.createElement('a');
    a.href = png;
    a.download = filename;
    a.click();
    setStatus('PNG downloaded');
    setTimeout(() => setStatus(''), 2500);
  };

  const onWhatsApp = async () => {
    track('share');
    const text = buildVerdictShareText(input);
    try {
      const png = renderVerdictCardPng(input);
      if (png && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const blob = await (await fetch(png)).blob();
        const file = new File([blob], filename, { type: 'image/png' });
        if (typeof (navigator as any).canShare === 'function' && (navigator as any).canShare({ files: [file] })) {
          await navigator.share({ title: 'Checked free on Job Acquisition OS', text, files: [file] });
          return;
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
    }
    const waUrl = buildWhatsAppShareUrl(input);
    const win = window.open(waUrl, '_blank', 'noopener,noreferrer');
    if (!win) {
      try {
        await navigator.clipboard.writeText(text);
        setStatus('Share summary copied to clipboard');
        setTimeout(() => setStatus(''), 2500);
      } catch { /* ignore */ }
    }
  };

  const linkedInUrl = buildLinkedInShareUrl(input.kind);

  return (
    <div className="mt-3 rounded-xl border border-border bg-muted/30 p-3.5 grid gap-3" data-testid={`verdict-share-card-${input.kind}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-medium text-foreground">Share Anonymized Verdict Card</div>
        <span className="text-xs text-muted-foreground">Zero names, phones, emails, or company names</span>
      </div>
      <div className="overflow-hidden rounded-lg border border-border bg-[#14110f]">
        <canvas
          ref={canvasRef}
          aria-label={input.kind === 'scam' ? 'Anonymized Scam Shield verdict share card' : 'Anonymized Offer Shield verdict share card'}
          className="block h-auto w-full max-w-[540px]"
          data-testid={`verdict-canvas-${input.kind}`}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={onDownload} data-testid={`share-png-${input.kind}`}>
          <Download size={14} /> Download PNG
        </Button>
        <Button size="sm" variant="outline" onClick={onWhatsApp} data-testid={`share-wa-${input.kind}`}>
          <Share2 size={14} /> Share on WhatsApp
        </Button>
        <a
          href={linkedInUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('share')}
          data-testid={`share-li-${input.kind}`}
          className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border px-3 text-xs font-medium text-foreground hover:bg-muted"
        >
          <Share2 size={14} /> Share on LinkedIn
        </a>
        {status && (
          <span role="status" className="inline-flex items-center gap-1 text-xs font-medium text-primary">
            <Check size={13} /> {status}
          </span>
        )}
      </div>
    </div>
  );
}
