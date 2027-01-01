import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Phone, Volume2 } from 'lucide-react';
import { Badge, Button, Card, Input, Label, Select, Textarea } from './ui';
import { Steps } from './Steps';
import { VoiceOptInBar } from './VoiceOptInBar';
import { usePersisted } from '../lib/persist';
import { QUESTIONS, ROUNDS, analyze, keysFrom, highlight, type Analysis, type Round, fillRole } from '../lib/voiceInterview';
import {
  TinyASRSTTEngine,
  TINYASR_UNAVAILABLE,
  TINYASR_UNAVAILABLE_MESSAGE,
  getVoicePreference,
  subscribeVoicePreference,
} from '../lib/tinyasrSTT';
import { speakInterviewer, stopInterviewerVoice } from '../lib/interviewerVoice';
import { CREDIT } from '../lib/brand';

interface Turn { q: string; answer: string; secs: number | null; a: Analysis }

/**
 * Voice interview practice using the voluntary On-Device Voice Kit
 * (TinyASR on-device speech-to-text + Gemini Neural TTS).
 * Voice is OFF by default; typed mode works fully without downloading any model.
 */
export function VoiceInterview({ onTurn }: { onTurn?: (a: Analysis, q: string) => void } = {}) {
  const [cfg, setCfg] = usePersisted('jaos_voice_cfg', { role: '', round: 'hr' as Round });
  const [turns, setTurns] = usePersisted<Turn[]>('jaos_voice_turns', []);
  const [pref, setPref] = useState(getVoicePreference);
  const [idx, setIdx] = useState(-1);
  const [follow, setFollow] = useState(false);
  const [text, setText] = useState('');
  const [rec, setRec] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [secs, setSecs] = useState(0);
  const [micNote, setMicNote] = useState<string | null>(null);
  const [ttsNote, setTtsNote] = useState<string | null>(null);

  const sttRef = useRef<TinyASRSTTEngine | null>(null);
  const t0 = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const qs = QUESTIONS[cfg.round];
  const role = cfg.role;
  const cur = idx >= 0 && idx < qs.length ? qs[idx] : null;
  const qText = cur ? (follow ? cur.follow : fillRole(cur.q, role)) : '';

  useEffect(() => subscribeVoicePreference(() => setPref(getVoicePreference())), []);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
    sttRef.current?.discard();
    stopInterviewerVoice();
  }, []);

  const stopListening = () => {
    if (resumeTimer.current) { clearTimeout(resumeTimer.current); resumeTimer.current = null; }
    if (timer.current) { clearInterval(timer.current); timer.current = null; }
    sttRef.current?.stop();
    setRec(false);
  };

  const speakQuestion = (questionText: string) => {
    const p = getVoicePreference();
    if (!p.enabled || !p.speakQuestions || !questionText.trim()) return;
    // Pause listening while interviewer speaks so TinyASR never hears itself.
    const wasListening = sttRef.current?.isActive() ?? false;
    if (wasListening) stopListening();
    setTtsNote(null);
    void speakInterviewer(questionText, cfg.round, p.language, {
      onStart: () => setSpeaking(true),
      onError: (msg) => setTtsNote(msg),
      onEnd: () => {
        setSpeaking(false);
        if (wasListening) {
          resumeTimer.current = setTimeout(() => { void startListening(); }, 200);
        }
      },
    });
  };

  const ask = (i: number, f: boolean) => {
    setIdx(i);
    setFollow(f);
    setText('');
    setSecs(0);
    setMicNote(null);
    const q = qs[i];
    if (q) speakQuestion(f ? q.follow : fillRole(q.q, role));
  };

  const start = () => {
    setTurns([]);
    ask(0, false);
  };

  const startListening = async () => {
    const p = getVoicePreference();
    if (!p.enabled) return;
    stopInterviewerVoice();
    setSpeaking(false);
    setMicNote(null);
    const baseText = text.trim();
    const engine = new TinyASRSTTEngine(
      {
        onInterimText: (t) => setText(baseText ? `${baseText} ${t}`.trim() : t),
        onFinalText: (t) => {
          if (t) setText(baseText ? `${baseText} ${t}`.trim() : t);
        },
        onError: (err) => {
          if (err === 'no-speech') {
            setMicNote('No speech detected — tap Speak answer to try again, or type below.');
          } else if (err === 'not-allowed') {
            setMicNote('Microphone permission was denied. Allow mic access or type your answer.');
          } else if (err === TINYASR_UNAVAILABLE) {
            setMicNote(TINYASR_UNAVAILABLE_MESSAGE);
          } else {
            setMicNote(`Voice capture issue (${err}). You can retry or keep typing.`);
          }
        },
        onEnd: () => {
          if (timer.current) { clearInterval(timer.current); timer.current = null; }
          setRec(false);
        },
      },
      { language: p.language, continuous: true }
    );
    sttRef.current = engine;
    t0.current = Date.now();
    setSecs(0);
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => setSecs(Math.round((Date.now() - t0.current) / 1000)), 500);
    setRec(true);
    await engine.start();
  };

  const submit = () => {
    stopListening();
    if (!cur) return;
    const spokenSecs = pref.enabled && secs > 0 ? secs : null;
    const a = analyze(text, spokenSecs, follow ? keysFrom(cur.follow) : cur.keys, cfg.round);
    setTurns([...turns, { q: qText, answer: text, secs: spokenSecs, a }]);
    onTurn?.(a, qText);
    if (!follow) ask(idx, true);
    else if (idx + 1 < qs.length) ask(idx + 1, false);
    else {
      setIdx(qs.length);
      speakQuestion('Thank you. That is the end of this practice round.');
    }
  };

  const overall = turns.length ? Math.round(turns.reduce((s, x) => s + x.a.score, 0) / turns.length) : null;
  const replay = () => {
    let i = 0;
    const next = () => {
      if (i < turns.length) {
        speakQuestion(turns[i].q);
        i++;
      }
    };
    next();
    return next;
  };
  const [replayNext, setReplayNext] = useState<null | (() => void)>(null);
  const [rt, setRt] = useState(0);
  useEffect(() => {
    if (!replayNext) return;
    const h = setInterval(() => setRt((x) => x + 1), 1000);
    return () => clearInterval(h);
  }, [replayNext]);

  return (
    <div data-testid="voice-interview">
      <Steps
        id="voice"
        title="Quick drills (optional voice)"
        steps={[
          { title: 'Pick your role and round', body: 'Then press Start drill. Enable optional voice if you want to speak out loud.' },
          { title: 'Answer by voice or typing', body: 'Speech-to-text runs privately on your device; press Stop when done, then Submit.' },
          { title: 'Read your scores and transcript', body: 'Fillers are highlighted. Then read "Say it more naturally".' },
          { title: 'Replay it as a real call', body: 'Answer again with the timer running until it feels natural.' },
        ]}
      />
      <Card className="mb-5 grid min-w-0 gap-4">
        <VoiceOptInBar compact ttsNotice={ttsNote} />
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="min-w-0">
            <Label htmlFor="vr">Role</Label>
            <Input id="vr" value={cfg.role} placeholder="e.g. Operations team lead" onChange={(e) => setCfg({ ...cfg, role: e.target.value })} />
          </div>
          <div className="min-w-0">
            <Label htmlFor="vd">Round</Label>
            <Select id="vd" className="w-full" value={cfg.round} onChange={(e) => { setCfg({ ...cfg, round: e.target.value as Round }); setIdx(-1); }}>
              {(Object.keys(ROUNDS) as Round[]).map((k) => <option key={k} value={k}>{ROUNDS[k]}</option>)}
            </Select>
          </div>
          <div className="flex items-end">
            <Button onClick={start} data-testid="voice-start" className="whitespace-nowrap">
              <Phone size={16} /> Start drill
            </Button>
          </div>
        </div>

        {cur && (
          <div className="grid gap-3 rounded-2xl border border-border bg-background/60 p-4" data-testid="voice-question">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Question {idx + 1} of {qs.length}{follow ? ' · follow-up' : ''}</span>
              {speaking && <Badge tone="primary">Interviewer speaking…</Badge>}
            </div>
            <div className="flex items-start justify-between gap-3">
              <p className="font-medium leading-relaxed">{qText}</p>
              {pref.enabled && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label="Replay question aloud"
                  onClick={() => speakQuestion(qText)}
                  className="shrink-0 whitespace-nowrap"
                >
                  <Volume2 size={15} /> Replay
                </Button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {pref.enabled ? (
                rec ? (
                  <Button variant="outline" onClick={stopListening} data-testid="voice-stop" className="whitespace-nowrap">
                    <Square size={15} /> Stop ({secs}s)
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    disabled={speaking}
                    onClick={() => void startListening()}
                    data-testid="voice-mic"
                    className="whitespace-nowrap"
                  >
                    <Mic size={15} /> {speaking ? 'Wait for interviewer…' : 'Answer by voice'}
                  </Button>
                )
              ) : (
                <span className="text-xs text-muted-foreground">Typing mode active — enable voice above to speak aloud.</span>
              )}
            </div>
            {micNote && <p role="status" className="text-xs text-muted-foreground">{micNote}</p>}
            <Textarea
              aria-label="Your answer"
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={pref.enabled ? 'Your spoken transcript appears here. You can edit or type directly.' : 'Type your answer here.'}
            />
            <Button className="w-fit whitespace-nowrap" disabled={text.trim().length < 3} onClick={submit} data-testid="voice-submit">
              Submit answer
            </Button>
          </div>
        )}
        {idx >= qs.length && <p className="text-sm text-muted-foreground">Drill finished.</p>}
      </Card>

      {turns.length > 0 && (
        <Card className="mb-5 grid min-w-0 gap-3" data-testid="voice-results">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-medium">Your scores</h2>
            <Badge tone="primary">Overall {overall}/100</Badge>
          </div>
          {turns.map((x, i) => (
            <div key={i} className="grid gap-2 rounded-2xl border border-border p-3.5 text-sm [overflow-wrap:anywhere]">
              <b>{x.q}</b>
              {x.a.noAnswer && <Badge tone="danger">No real answer detected</Badge>}
              {x.a.tooShort && <Badge tone="gold">Answer too short</Badge>}
              <div className="flex flex-wrap gap-2">
                <Badge tone="primary">Answer {x.a.score}/100</Badge>
                <Badge>Content {x.a.content}</Badge>
                <Badge>Delivery {x.a.delivery}</Badge>
                {x.a.wpm != null && <Badge>{x.a.wpm} wpm</Badge>}
                <Badge>{x.a.words} words</Badge>
                <Badge>STAR {Object.values(x.a.star).filter(Boolean).length}/4</Badge>
              </div>
              <p data-testid="voice-transcript">
                {highlight(x.answer).map((p, k) =>
                  p.filler ? <mark key={k} className="rounded bg-danger/12 px-0.5 text-danger">{p.text}</mark> : <span key={k}>{p.text}</span>
                )}
              </p>
              {x.a.tips.length > 0 && (
                <ul className="list-disc pl-5 text-muted-foreground">
                  {x.a.tips.map((t) => <li key={t}>{t}</li>)}
                </ul>
              )}
              <div className="rounded-xl bg-muted/50 p-2.5">
                <div className="text-xs text-muted-foreground">Say it more naturally (your words, cleaned up)</div>
                {x.a.rewrite || '—'}
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              disabled={!pref.enabled}
              onClick={() => { setRt(0); setReplayNext(() => replay()); }}
              data-testid="voice-replay"
              className="whitespace-nowrap"
            >
              <Phone size={15} /> Replay as a real call
            </Button>
            {replayNext && (
              <>
                <span className="font-mono text-sm">{Math.floor(rt / 60)}:{String(rt % 60).padStart(2, '0')}</span>
                <Button variant="ghost" onClick={() => replayNext()} className="whitespace-nowrap">Next question</Button>
                <Button variant="ghost" onClick={() => { stopInterviewerVoice(); setReplayNext(null); }} className="whitespace-nowrap">End call</Button>
              </>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Scores come from local rules (keywords, STAR markers, words per minute, filler and slang lists). Saved only in your browser. {CREDIT}.
          </p>
        </Card>
      )}
    </div>
  );
}
