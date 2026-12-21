// Local / CI run of the generic ingest: npx tsx scripts/gov-ingest/cli.ts (writes data/gov-postings.json). Akash Sync Agent.
import { mkdirSync, writeFileSync } from 'node:fs';
import { run } from './ingest.js';
{
  const out = await run(); mkdirSync('data', { recursive: true }); writeFileSync('data/gov-postings.json', JSON.stringify(out));
  console.log(JSON.stringify({ stats: out.stats, sources: out.sources.map((s) => s.id + ':' + s.status + ':' + s.found + (s.reason ? ' (' + s.reason + ')' : '')) }, null, 1));
}
