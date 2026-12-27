import React, { useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { Button, Card, Input, Label, Textarea } from './ui';

interface Comment { id: string; at: string; name: string; message: string; page: string; reply: string; replyAt: string }
const CACHE_KEY = 'jaos_comments_swr_v1';

function readCache(): { list: Comment[]; connected: boolean } | null {
  try { const raw = sessionStorage.getItem(CACHE_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
}

export default function Comments({ page = 'feedback' }: { page?: string }) {
  const cached = readCache();
  const [list, setList] = useState<Comment[]>(cached?.list || []);
  const [connected, setConnected] = useState(cached ? cached.connected : true);
  const [loading, setLoading] = useState(!cached);
  const [loadErr, setLoadErr] = useState('');
  const [f, setF] = useState({ name: '', email: '', message: '', website: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    let alive = true;
    fetch('/api/comments')
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        const nextList = Array.isArray(d.comments) ? d.comments : [];
        const nextConn = d.connected !== false;
        setList(nextList);
        setConnected(nextConn);
        try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ list: nextList, connected: nextConn })); } catch { /* ignore */ }
      })
      .catch(() => { if (alive && !cached) setLoadErr('Could not load community notes right now.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setState('sending'); setMsg('');
    try {
      const r = await fetch('/api/comments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, page }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setState('error'); setMsg(d.error || 'Could not send.'); return; }
      setState('sent'); setF({ name: '', email: '', message: '', website: '' });
    } catch { setState('error'); setMsg('Network error. Try again.'); }
  };

  return (
    <Card className="grid gap-4" data-testid="comments">
      <div className="flex items-center gap-2">
        <MessageSquare size={18} className="text-primary" />
        <h2 className="text-3xl">Community notes</h2>
        {list.length > 0 && <span className="text-sm text-muted-foreground" data-testid="comments-count">({list.length})</span>}
      </div>
      <p className="text-sm text-muted-foreground">Public notes and questions, reviewed before they appear. Your email is never shown.</p>
      {loading ? (
        <div className="grid gap-2 animate-pulse" aria-label="Loading community notes" role="status">
          <div className="h-16 rounded-2xl bg-muted" />
        </div>
      ) : list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-4 text-sm text-muted-foreground" data-testid="comments-prompt-card">
          {loadErr || (connected ? 'Have a tip, offer-letter question, or feature request? Share a note below — approved notes appear here.' : 'Community notes are opening soon — use the feedback form above in the meantime.')}
        </div>
      ) : (
        <ul className="grid gap-3">{list.map((c) => (
          <li key={c.id} className="rounded-2xl border border-border p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><b className="text-foreground">{c.name}</b><span>{c.at}</span></div>
            <p className="mt-1 whitespace-pre-wrap">{c.message}</p>
            {c.reply && <div className="mt-3 rounded-xl border-l-2 border-primary bg-primary/5 p-3"><div className="text-xs font-medium text-primary">Akash Sync Agent team{c.replyAt ? ` · ${c.replyAt}` : ''}</div><p className="mt-1 whitespace-pre-wrap">{c.reply}</p></div>}
          </li>))}</ul>
      )}
      <form onSubmit={send} className="grid gap-3 rounded-2xl border border-border p-4" aria-label="Add a comment">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor="cn" hint="optional, shown">Name</Label><Input id="cn" maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Anonymous" /></div>
          <div><Label htmlFor="ce" hint="optional, private">Email</Label><Input id="ce" type="email" maxLength={120} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        </div>
        <div className="hidden" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} name="website" /></label></div>
        <div><Label htmlFor="cm">Comment</Label><Textarea id="cm" rows={3} maxLength={1500} required value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="A tip, a question or what worked for you. No phone numbers or resumes, please." /></div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={state === 'sending' || f.message.trim().length < 3}>{state === 'sending' ? 'Sending…' : 'Post comment'}</Button>
          {state === 'sent' && <span role="status" className="text-sm text-primary">Thanks! Your comment will appear once it is approved.</span>}
          {state === 'error' && <span role="alert" className="text-sm text-danger">{msg}</span>}
        </div>
      </form>
    </Card>
  );
}
