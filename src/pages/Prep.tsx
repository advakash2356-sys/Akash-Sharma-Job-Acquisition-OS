import React, { useEffect, useRef, useState } from 'react';
import { Briefcase, CheckCircle2, Mic, Send, Square, Volume2 } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Label, PageHeader, Select, Textarea } from '../components/ui';
import { AiError_, RunButton, useAiAction } from '../components/AiPanel';
import { VoiceInterview } from '../components/VoiceInterview';
import { VoiceOptInBar } from '../components/VoiceOptInBar';
import { useApp } from '../lib/state';
import { STAGES, type MockTurn, type StageId, type StagePrep } from '../lib/prep';
import { analyze } from '../lib/voiceInterview';
import {
  TinyASRSTTEngine,
  TINYASR_UNAVAILABLE,
  TINYASR_UNAVAILABLE_MESSAGE,
  getVoicePreference,
  subscribeVoicePreference,
} from '../lib/tinyasrSTT';
import { speakInterviewer, stopInterviewerVoice } from '../lib/interviewerVoice';
import { today } from '../lib/utils';

/** Face the screening: per job and per round, likely questions with STAR drafts from real resume facts, red flags, questions to ask, and an optional voice mock interview. */
export default function PrepPage() {
  const { jobs, setJobs, selectedJobId, go, hasResume } = useApp();
  const [id, setId] = useState(selectedJobId);
  const job = jobs.find((j) => j.id === id) || jobs.find((j) => j.id === selectedJobId) || jobs.find((j) => j.status === 'Interviewing' || j.status === 'Screening') || jobs[0];
  const [stage, setStage] = useState<StageId>('recruiter');
  const prep = useAiAction<StagePrep>('stage-prep', job);
  const mock = useAiAction<{ feedback: string; score: number; nextQuestion: string; done: boolean }>('mock-interview', job);
  const [answer, setAnswer] = useState('');

  // Voluntary voice state for the Gemini Mock Interview
  const [voicePref, setVoicePref] = useState(getVoicePreference);
  const [rec, setRec] = useState(false);
  const [secs, setSecs] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const sttRef = useRef<TinyASRSTTEngine | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resumeRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const t0Ref = useRef(0);

  useEffect(() => subscribeVoicePreference(() => setVoicePref(getVoicePreference())), []);

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (resumeRef.current) clearTimeout(resumeRef.current);
    sttRef.current?.discard();
    stopInterviewerVoice();
  }, []);

  if (!job) {
    return (
      <>
        <PageHeader eyebrow="Face the screening" title="Interview prep" />
        <EmptyState icon={<Briefcase size={32} />} title="Add a job first" body="Prep is built from a job post and your resume." action={<Button onClick={() => go('jobs')}>Go to Jobs</Button>} />
        <div className="mt-5"><VoiceInterview /></div>
      </>
    );
  }

  const patch = (p: object) => setJobs((js) => js.map((j) => (j.id === job.id ? { ...j, ...p } : j)));
  const sp = job.stagePrep?.[stage];
  const turns: MockTurn[] = job.mock?.[stage] || [];
  const st = STAGES.find((s) => s.id === stage)!;

  const stopMic = () => {
    if (resumeRef.current) { clearTimeout(resumeRef.current); resumeRef.current = null; }
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    sttRef.current?.stop();
    setRec(false);
  };

  const speakTurn = (text: string) => {
    const p = getVoicePreference();
    if (!p.enabled || !p.speakQuestions || !text.trim()) return;
    // Pause listening while the interviewer speaks so TinyASR never picks up playback.
    const wasListening = sttRef.current?.isActive() ?? false;
    if (wasListening) stopMic();
    setTtsNotice(null);
    void speakInterviewer(text, stage, p.language, {
      onStart: () => setSpeaking(true),
      onError: (msg) => setTtsNotice(msg),
      onEnd: () => {
        setSpeaking(false);
        if (wasListening) {
          resumeRef.current = setTimeout(() => { void startMic(); }, 200);
        }
      },
    });
  };

  const startMic = async () => {
    const p = getVoicePreference();
    if (!p.enabled) return;
    stopInterviewerVoice();
    setSpeaking(false);
    setMicNotice(null);
    const prefix = answer.trim();
    const engine = new TinyASRSTTEngine(
      {
        onInterimText: (t) => setAnswer(prefix ? `${prefix} ${t}`.trim() : t),
        onFinalText: (t) => {
          if (t) setAnswer(prefix ? `${prefix} ${t}`.trim() : t);
        },
        onError: (err) => {
          if (err === 'no-speech') {
            setMicNotice('No speech heard — tap Speak answer to try again, or type below.');
          } else if (err === 'not-allowed') {
            setMicNotice('Microphone permission was denied. Allow mic access or type your answer.');
          } else if (err === TINYASR_UNAVAILABLE) {
            setMicNotice(TINYASR_UNAVAILABLE_MESSAGE);
          } else {
            setMicNotice(`Voice capture issue (${err}). You can retry or keep typing.`);
          }
        },
        onEnd: () => {
          if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
          setRec(false);
        },
      },
      { language: p.language, continuous: true }
    );
    sttRef.current = engine;
    t0Ref.current = Date.now();
    setSecs(0);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => setSecs(Math.round((Date.now() - t0Ref.current) / 1000)), 500);
    setRec(true);
    await engine.start();
  };

  const step = async (text?: string) => {
    stopMic();
    const spokenSecs = text && voicePref.enabled && secs > 0 ? secs : null;
    const hist: MockTurn[] = text ? [...turns, { role: 'candidate' as const, text, secs: spokenSecs }] : turns;
    const r = await mock.run({ stage, history: hist });
    if (!r) return;
    const withFb = text
      ? hist.map((t, i) => (i === hist.length - 1 ? { ...t, feedback: r.feedback, score: r.score } : t))
      : hist;
    const replyText = r.done ? `Interview complete. ${r.feedback}` : r.nextQuestion;
    patch({
      mock: {
        ...(job.mock || {}),
        [stage]: [...withFb, { role: 'interviewer' as const, text: replyText }],
      },
    });
    setAnswer('');
    setSecs(0);
    speakTurn(replyText);
  };

  const candidateTurns = turns.filter((t) => t.role === 'candidate');
  const scores = candidateTurns.filter((t) => typeof t.score === 'number' && t.score > 0).map((t) => t.score!);
  const avgScore = scores.length > 0 ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null;
  const lastTurn = turns[turns.length - 1];
  const isFinished = !!lastTurn && lastTurn.role === 'interviewer' && /^(Done.|Interview complete.)/i.test(lastTurn.text);

  // Aggregate local delivery stats across spoken/typed candidate turns for the summary
  const deliveryStats = candidateTurns.map((t) => analyze(t.text, t.secs ?? null, [], 'behavioural'));
  const totalFillers = deliveryStats.reduce((sum, a) => sum + a.fillers.reduce((s, f) => s + f.n, 0), 0);
  const avgWords = deliveryStats.length ? Math.round(deliveryStats.reduce((s, a) => s + a.words, 0) / deliveryStats.length) : 0;

  return (
    <>
      <PageHeader
        eyebrow="Face the screening"
        title="Interview prep"
        subtitle="For each round: likely questions, answer drafts built only from your resume, the red flags a recruiter would spot, and an optional voice mock interview with feedback. AI-generated (Google Gemini) — review before use."
      />
      <Card className="mb-5 grid gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[240px] flex-1">
            <Label htmlFor="prep-job">Job</Label>
            <Select id="prep-job" value={job.id} onChange={(e) => setId(e.target.value)}>
              {jobs.map((j) => <option key={j.id} value={j.id}>{j.title} · {j.company} ({j.status})</option>)}
            </Select>
          </div>
        </div>
        <div role="tablist" aria-label="Interview round" className="flex flex-wrap gap-2">
          {STAGES.map((s) => (
            <button
              key={s.id}
              role="tab"
              aria-selected={stage === s.id}
              data-testid={`stage-${s.id}`}
              onClick={() => { stopMic(); stopInterviewerVoice(); setStage(s.id); }}
              className={`min-h-11 whitespace-nowrap rounded-full border px-4 text-sm cursor-pointer ${stage === s.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}
            >
              {s.label}{job.stagePrep?.[s.id] ? ' ✓' : ''}
            </button>
          ))}
        </div>
        {job.interviews.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Your rounds for this job: {job.interviews.map((i) => `${i.round} (${i.date.slice(0, 10)})`).join(', ')}. Pick the matching tab above.
          </p>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card data-testid="mock-interview" className="grid content-start gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-2xl">Mock interview</h2>
              <p className="text-xs text-muted-foreground">{st.label} · {job.title} at {job.company}</p>
            </div>
            <div className="flex items-center gap-2">
              {speaking && <Badge tone="primary">Interviewer speaking…</Badge>}
              {avgScore != null && <Badge tone="gold">Average {avgScore}/10</Badge>}
            </div>
          </div>

          <VoiceOptInBar compact ttsNotice={ttsNotice} />
          <AiError_ error={mock.error} go={go} />

          <div className="grid max-h-[460px] gap-2.5 overflow-y-auto pr-1" aria-live="polite" data-testid="mock-turns">
            {turns.map((t, i) => {
              const localA = t.role === 'candidate' ? analyze(t.text, t.secs ?? null, [], 'behavioural') : null;
              const fillerCount = localA ? localA.fillers.reduce((s, f) => s + f.n, 0) : 0;
              const starCount = localA ? Object.values(localA.star).filter(Boolean).length : 0;
              return (
                <div
                  key={i}
                  data-testid={`mock-turn-${t.role}`}
                  className={`rounded-2xl p-3.5 text-sm [overflow-wrap:anywhere] ${t.role === 'interviewer' ? 'bg-muted/60' : 'ml-4 border border-border bg-background/70'}`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="label text-muted-foreground">{t.role === 'interviewer' ? 'Interviewer' : 'You'}</span>
                    {t.role === 'interviewer' && voicePref.enabled && (
                      <button
                        type="button"
                        aria-label="Replay question aloud"
                        onClick={() => speakTurn(t.text)}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-muted-foreground hover:bg-background hover:text-foreground cursor-pointer"
                      >
                        <Volume2 size={13} /> Replay
                      </button>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed">{t.text}</p>
                  {localA && (
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      <Badge>{localA.words} words</Badge>
                      <Badge>STAR {starCount}/4</Badge>
                      <Badge tone={fillerCount > 2 ? 'gold' : 'muted'}>{fillerCount} fillers</Badge>
                      {localA.wpm != null && <Badge>{localA.wpm} wpm</Badge>}
                    </div>
                  )}
                  {t.feedback && (
                    <p className="mt-2 rounded-xl bg-primary/10 p-2.5 text-xs leading-relaxed" data-testid="mock-feedback">
                      <b>Feedback{t.score ? ` · ${t.score}/10` : ''}:</b> {t.feedback}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {isFinished && (
            <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3.5 text-sm grid gap-2" data-testid="mock-summary">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 size={16} className="text-primary" /> Session summary
              </div>
              <div className="flex flex-wrap gap-2">
                {avgScore != null && <Badge tone="gold">Average {avgScore}/10</Badge>}
                <Badge>{candidateTurns.length} answers</Badge>
                <Badge>Avg {avgWords} words</Badge>
                <Badge>{totalFillers} total fillers</Badge>
              </div>
            </div>
          )}

          {turns.length === 0 ? (
            <div className="grid gap-3">
              <p className="text-sm text-muted-foreground">
                One question at a time for the <b>{st.label}</b> round, tailored to <b>{job.title}</b> and your resume. Answer by typing — or enable optional voice above to speak aloud and hear the interviewer.
              </p>
              <RunButton loading={mock.loading} onClick={() => void step()}>Start mock interview</RunButton>
            </div>
          ) : (
            <div className="grid gap-2.5">
              {voicePref.enabled && !isFinished && (
                <div className="flex flex-wrap items-center gap-2">
                  {rec ? (
                    <Button variant="outline" onClick={stopMic} data-testid="mock-mic-stop" className="whitespace-nowrap">
                      <Square size={14} /> Stop listening ({secs}s)
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      disabled={mock.loading || speaking}
                      onClick={() => void startMic()}
                      data-testid="mock-mic-start"
                      className="whitespace-nowrap"
                    >
                      <Mic size={14} /> {speaking ? 'Interviewer speaking…' : 'Speak answer'}
                    </Button>
                  )}
                  {micNotice && <span className="text-xs text-muted-foreground">{micNotice}</span>}
                </div>
              )}

              {!isFinished && (
                <Textarea
                  aria-label="Your mock interview answer"
                  data-testid="mock-answer-input"
                  rows={3}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder={voicePref.enabled ? 'Speak your answer or type it here…' : 'Type your answer…'}
                />
              )}

              <div className="flex flex-wrap gap-2">
                {!isFinished && (
                  <Button
                    disabled={mock.loading || !answer.trim()}
                    onClick={() => void step(answer.trim())}
                    data-testid="mock-send-btn"
                    className="whitespace-nowrap"
                  >
                    <Send size={14} /> {mock.loading ? 'Thinking…' : 'Send answer'}
                  </Button>
                )}
                {!isFinished && candidateTurns.length >= 2 && (
                  <Button
                    variant="outline"
                    disabled={mock.loading}
                    onClick={() => void step('Please wrap up the interview and give me my overall summary.')}
                    data-testid="mock-wrapup-btn"
                    className="whitespace-nowrap"
                  >
                    Finish &amp; summarize
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={() => {
                    stopMic();
                    stopInterviewerVoice();
                    setAnswer('');
                    patch({ mock: { ...(job.mock || {}), [stage]: [] } });
                  }}
                  className="whitespace-nowrap"
                >
                  Start over
                </Button>
              </div>
            </div>
          )}
        </Card>

        <Card className="grid content-start gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-2xl">{st.label}</h2>
              <p className="text-xs text-muted-foreground">Focus: {st.focus}</p>
            </div>
            <RunButton
              loading={prep.loading}
              disabled={!hasResume}
              onClick={async () => {
                const r = await prep.run({ stage });
                if (r) patch({ stagePrep: { ...(job.stagePrep || {}), [stage]: { ...r, generatedAt: today() } } });
              }}
            >
              {sp ? 'Refresh prep' : 'Build prep'}
            </RunButton>
          </div>
          {!hasResume && <p className="text-sm text-danger">Add your resume first so answer drafts use real facts.</p>}
          <AiError_ error={prep.error} go={go} />
          {sp && (
            <div className="grid gap-5 text-sm">
              <p className="rounded-xl bg-muted/60 p-3">{sp.focus}</p>
              <div className="grid gap-3">
                <h3 className="font-semibold">Likely questions &amp; STAR drafts</h3>
                {sp.questions.map((q, i) => (
                  <details key={i} className="rounded-xl border border-border p-3" open={i === 0}>
                    <summary className="cursor-pointer font-medium">{q.question}</summary>
                    <p className="mt-2 text-xs text-muted-foreground"><b>Why they ask:</b> {q.why}</p>
                    <div className="mt-2 grid gap-1">
                      <p><b>S:</b> {q.star.situation}</p>
                      <p><b>T:</b> {q.star.task}</p>
                      <p><b>A:</b> {q.star.action}</p>
                      <p><b>R:</b> {q.star.result}</p>
                    </div>
                    <p className={`mt-2 text-xs ${/^No matching fact/i.test(q.factUsed) ? 'text-danger' : 'text-muted-foreground'}`}>
                      <b>From your resume:</b> {q.factUsed}
                    </p>
                  </details>
                ))}
              </div>
              <div>
                <h3 className="mb-2 font-semibold">Red flags a recruiter would see</h3>
                <ul className="grid gap-2">
                  {sp.redFlags.map((r, i) => (
                    <li key={i} className="rounded-xl bg-danger/5 p-3">
                      <b>{r.flag}</b><br />
                      <span className="text-muted-foreground">{r.howToAddress}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-2 font-semibold">Questions to ask them</h3>
                <ul className="list-disc pl-5">{sp.askThem.map((q, i) => <li key={i}>{q}</li>)}</ul>
              </div>
            </div>
          )}
        </Card>
      </div>

      <div className="mt-6">
        <VoiceInterview />
      </div>
    </>
  );
}
