import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Loader2, ShieldCheck, Trash2, Volume2, VolumeX } from 'lucide-react';
import { Badge, Button } from './ui';
import {
  TINYASR_PACK_INFO,
  clearTinyASRCache,
  getTinyASRLoadState,
  getVoicePreference,
  isTinyASRCached,
  isTinyASRSupported,
  preloadTinyASR,
  setVoicePreference,
  subscribeTinyASRLoad,
  subscribeVoicePreference,
  type TinyASRLanguage,
} from '../lib/tinyasrSTT';
import { stopInterviewerVoice } from '../lib/interviewerVoice';

interface Props {
  /** Compact layout when embedded inside a card. */
  compact?: boolean;
  /** Optional TTS status notice to display calmly. */
  ttsNotice?: string | null;
}

/**
 * Voluntary on-device voice opt-in bar.
 * Voice is OFF by default — zero bytes download until the user clicks "Enable voice".
 */
export function VoiceOptInBar({ compact = false, ttsNotice }: Props) {
  const [pref, setPref] = useState(getVoicePreference);
  const [load, setLoad] = useState(getTinyASRLoadState);
  const [cached, setCached] = useState(false);
  const [removing, setRemoving] = useState(false);
  const supported = isTinyASRSupported();
  const pack = TINYASR_PACK_INFO[pref.language];

  useEffect(() => {
    const unsubPref = subscribeVoicePreference(() => setPref(getVoicePreference()));
    const unsubLoad = subscribeTinyASRLoad(() => setLoad(getTinyASRLoadState()));
    return () => { unsubPref(); unsubLoad(); };
  }, []);

  useEffect(() => {
    let alive = true;
    void isTinyASRCached(pref.language).then((hit) => { if (alive) setCached(hit); });
    return () => { alive = false; };
  }, [pref.language, load.status]);

  const handleEnable = async (lang: TinyASRLanguage = pref.language) => {
    setVoicePreference({ enabled: true, language: lang });
    try {
      await preloadTinyASR(lang);
      setCached(true);
    } catch {
      // Reflected via subscribeTinyASRLoad
    }
  };

  const handleLanguageChange = async (lang: TinyASRLanguage) => {
    setVoicePreference({ language: lang });
    if (pref.enabled) {
      try {
        await preloadTinyASR(lang);
        setCached(true);
      } catch {
        // Reflected in load state
      }
    }
  };

  const handleDisable = () => {
    stopInterviewerVoice();
    setVoicePreference({ enabled: false });
  };

  const handleRemoveData = async () => {
    setRemoving(true);
    stopInterviewerVoice();
    try {
      await clearTinyASRCache();
      setCached(false);
    } finally {
      setRemoving(false);
    }
  };

  const isLoading = load.status === 'loading';
  const isReady = pref.enabled && (load.status === 'ready' || cached) && load.language !== null;
  const pct = Math.max(0, Math.min(100, load.progress));

  return (
    <div
      data-testid="voice-optin-bar"
      className={`rounded-2xl border border-border bg-muted/40 ${compact ? 'p-3.5' : 'p-4'} grid gap-3`}
    >
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="label text-muted-foreground">Optional voice mode</span>
          {pref.enabled ? (
            isLoading ? (
              <Badge tone="gold">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Loader2 size={12} className="animate-spin shrink-0" /> Downloading {pct}%
                </span>
              </Badge>
            ) : load.status === 'error' ? (
              <Badge tone="danger">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <AlertCircle size={12} className="shrink-0" /> Voice unavailable
                </span>
              </Badge>
            ) : (
              <Badge tone="primary">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <CheckCircle2 size={12} className="shrink-0" /> {isReady || cached ? 'Ready · Offline' : 'Voice on'}
                </span>
              </Badge>
            )
          ) : (
            <Badge>
              <span className="whitespace-nowrap">Off · Typing mode</span>
            </Badge>
          )}
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {pref.enabled
            ? 'Speech-to-text runs privately on your device; only text goes to the server. Interviewer questions play via natural AI voice.'
            : `One-time ~${pack.sizeMb} MB download, then works offline. Speech stays on your device. Typing always works without it.`}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Voice language"
          className="inline-flex rounded-full border border-border bg-background p-0.5 text-xs"
        >
          {(['en', 'hi'] as TinyASRLanguage[]).map((code) => (
            <button
              key={code}
              type="button"
              data-testid={`voice-lang-${code}`}
              onClick={() => handleLanguageChange(code)}
              disabled={isLoading}
              className={`min-h-8 whitespace-nowrap rounded-full px-3 font-medium transition-colors cursor-pointer ${
                pref.language === code
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {code === 'en' ? 'English' : 'Hindi'}
            </button>
          ))}
        </div>

        {!pref.enabled ? (
          <Button
            size="sm"
            variant="primary"
            data-testid="enable-voice-btn"
            disabled={!supported || isLoading}
            onClick={() => handleEnable(pref.language)}
            className="whitespace-nowrap shrink-0"
          >
            <Download size={14} /> Enable voice (~{pack.sizeMb} MB)
          </Button>
        ) : (
          <>
            <Button
              size="sm"
              variant="outline"
              data-testid="toggle-tts-btn"
              onClick={() => {
                if (pref.speakQuestions) stopInterviewerVoice();
                setVoicePreference({ speakQuestions: !pref.speakQuestions });
              }}
              className="whitespace-nowrap shrink-0"
            >
              {pref.speakQuestions ? <Volume2 size={14} /> : <VolumeX size={14} />}
              {pref.speakQuestions ? 'Interviewer audio on' : 'Interviewer muted'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              data-testid="disable-voice-btn"
              onClick={handleDisable}
              className="whitespace-nowrap shrink-0"
            >
              Turn off
            </Button>
          </>
        )}

        {(cached || pref.enabled) && (
          <Button
            size="sm"
            variant="ghost"
            data-testid="remove-voice-data-btn"
            disabled={removing || isLoading}
            onClick={handleRemoveData}
            className="whitespace-nowrap shrink-0 text-muted-foreground hover:text-danger"
          >
            <Trash2 size={14} /> {removing ? 'Removing…' : 'Remove voice data'}
          </Button>
        )}
      </div>

      {isLoading && (
        <div className="grid gap-1.5" role="status" aria-live="polite" data-testid="voice-download-progress">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Downloading {pack.label} speech pack (~{pack.sizeMb} MB, cached for offline use)…</span>
            <span className="font-mono [font-feature-settings:'zero']">{pct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-border">
            <div
              className="h-full origin-left rounded-full bg-primary transition-transform duration-200 ease-out"
              style={{ transform: `scaleX(${pct / 100})` }}
            />
          </div>
        </div>
      )}

      {!supported && (
        <p className="text-xs text-muted-foreground">
          This browser lacks WebAssembly AudioWorklet support for on-device voice. Typed interview mode works in full.
        </p>
      )}

      {load.status === 'error' && pref.enabled && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger/30 bg-danger/5 px-3 py-2 text-xs text-danger">
          <span>Couldn&apos;t load on-device voice ({load.error || 'network error'}). You can retry or keep typing.</span>
          <Button size="sm" variant="outline" onClick={() => handleEnable(pref.language)} className="whitespace-nowrap shrink-0">
            Retry download
          </Button>
        </div>
      )}

      {ttsNotice && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-border bg-background/80 px-3 py-2 text-xs text-muted-foreground">
          <AlertCircle size={14} className="shrink-0 text-primary" />
          <span>{ttsNotice}</span>
        </div>
      )}

      {pref.enabled && !isLoading && load.status !== 'error' && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck size={13} className="shrink-0 text-primary" />
          <span>On-device TinyASR ({pack.label}). Mic pauses automatically while the interviewer speaks.</span>
        </div>
      )}
    </div>
  );
}
