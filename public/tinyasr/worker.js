// TinyASR single-threaded WebAssembly worker. Apache-2.0; see LICENSE.
let x = null;
let model = 0;

function str(p) {
  if (!p) return null;
  const m = new Uint8Array(x.memory.buffer);
  let e = p;
  while (m[e]) e++;
  return new TextDecoder().decode(m.subarray(p, e));
}
function put(bytes) {
  const p = x.tinyasr_alloc(bytes.length);
  new Uint8Array(x.memory.buffer, p, bytes.length).set(bytes);
  return [p, bytes.length];
}
function free(a) { x.tinyasr_dealloc(a[0], a[1]); }
function call(fn) {
  const err = x.tinyasr_alloc(512);
  new Uint8Array(x.memory.buffer)[err] = 0;
  try {
    const p = fn(err, 512);
    if (!p) throw new Error(str(err) || 'TinyASR call failed');
    return p;
  } finally {
    x.tinyasr_dealloc(err, 512);
  }
}

async function handle(m) {
  if (m.type === 'load') {
    const mod = await WebAssembly.compile(m.wasm);
    x = new WebAssembly.Instance(mod, { env: { now: () => performance.now() / 1000 } }).exports;
    const a = put(new Uint8Array(m.model));
    const v = put(new Uint8Array(m.vad));
    try {
      model = call((e, n) => x.tinyasr_load(a[0], a[1], v[0], v[1], e, n));
    } finally {
      free(a);
      free(v);
    }
    return true;
  }
  if (m.type === 'transcribe') {
    const l = put(new TextEncoder().encode(m.lang + String.fromCharCode(0)));
    let f;
    try {
      f = call((e, n) => x.tinyasr_file_new(model, l[0], m.interim ? 1 : 0, e, n));
    } finally {
      free(l);
    }
    const words = [];
    const drain = () => {
      for (let r; (r = x.tinyasr_file_next(f));) words.push(...JSON.parse(str(r)));
    };
    try {
      for (let o = 0; o < m.pcm.length; o += 80000) {
        const part = m.pcm.subarray(o, Math.min(o + 80000, m.pcm.length));
        const a = put(new Uint8Array(part.buffer, part.byteOffset, part.byteLength));
        try { x.tinyasr_file_push(f, a[0], part.length); } finally { free(a); }
        drain();
      }
      x.tinyasr_file_finish(f);
      drain();
    } finally {
      x.tinyasr_file_free(f);
    }
    return words.map((w, i) => (i && !w.join ? ' ' : '') + w.text).join('').trim();
  }
  throw new Error('Unknown TinyASR worker message');
}

let queue = Promise.resolve();
onmessage = (ev) => {
  const m = ev.data;
  queue = queue.then(async () => {
    try {
      postMessage({ id: m.id, result: await handle(m) });
    } catch (e) {
      postMessage({ id: m.id, error: String(e && e.message || e) });
    }
  });
};
