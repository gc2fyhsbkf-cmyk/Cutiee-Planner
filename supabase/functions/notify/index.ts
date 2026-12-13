// =====================================================================
//  Our Home: "notify" Edge Function. Sends phone notifications.
//  Paste this WHOLE file into Supabase → Edge Functions → Deploy a new
//  function → Via Editor. Name the function:  notify
//  Then switch OFF "Verify JWT" for it (the function checks callers itself).
//
//  It does three jobs:
//   - action "key":    gives the app the public key phones subscribe with (made on first use)
//   - action "event":  "Sam added Milk to the list" → the OTHER person's phones
//   - action "hourly": called by the database every hour → morning summaries
//  No keys or secrets to set up: it creates and stores its own.
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const SB_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(SB_URL, SERVICE_KEY, { auth: { persistSession: false } });
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// --- webpush start (standard Web Push: RFC 8291 aes128gcm + RFC 8292 VAPID, Web Crypto only) ---
const enc = new TextEncoder();
const b64u = (buf: ArrayBuffer | Uint8Array) => {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64u = (s: string) => {
  const t = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(t); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
async function hmac(key: Uint8Array, data: Uint8Array) {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data as BufferSource));
}
async function makeVapidKeys() {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  const pub = b64u(await crypto.subtle.exportKey('raw', kp.publicKey));
  return { publicKey: pub, privateJwk: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d } };
}
async function vapidHeader(endpoint: string, vapid: { publicKey: string; privateJwk: JsonWebKey }, subject: string) {
  const aud = new URL(endpoint).origin;
  const header = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey('jwk', { ...vapid.privateJwk, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(header + '.' + claims));
  return `vapid t=${header}.${claims}.${b64u(sig)}, k=${vapid.publicKey}`;
}
async function encryptPayload(sub: { keys: { p256dh: string; auth: string } }, payload: Uint8Array) {
  const uaPublic = unb64u(sub.keys.p256dh);
  const authSecret = unb64u(sub.keys.auth);
  const as = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));
  const prkKey = await hmac(authSecret, shared);
  const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, enc.encode('Content-Encoding: aes128gcm\0\x01'))).slice(0, 16);
  const nonce = (await hmac(prk, enc.encode('Content-Encoding: nonce\0\x01'))).slice(0, 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, concat(payload, new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // record size 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}
/** Build the HTTP request that delivers one notification to one phone. */
async function buildPush(sub: { endpoint: string; keys: { p256dh: string; auth: string } }, message: unknown, vapid: { publicKey: string; privateJwk: JsonWebKey }, subject: string) {
  const body = await encryptPayload(sub, enc.encode(JSON.stringify(message)));
  return {
    endpoint: sub.endpoint,
    headers: {
      Authorization: await vapidHeader(sub.endpoint, vapid, subject),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '43200',
      Urgency: 'normal'
    },
    body
  };
}
// --- webpush end ---

/* ---------------- storage of keys + phones ---------------- */
async function config() {
  const { data } = await admin.from('push_config').select('*').eq('id', 1).maybeSingle();
  if (data && data.vapid_public && data.vapid_private) return data;
  const v = await makeVapidKeys();
  const row = { id: 1, vapid_public: v.publicKey, vapid_private: v.privateJwk };
  const { data: saved, error } = await admin.from('push_config').upsert(row).select('*').single();
  if (error) throw error;
  // first run: start the hourly job that sends morning summaries
  await admin.rpc('ensure_push_cron', { p_url: `${SB_URL}/functions/v1/notify` });
  return saved;
}

async function sendTo(subs: any[], message: Record<string, unknown>) {
  const cfg = await config();
  const vapid = { publicKey: cfg.vapid_public, privateJwk: cfg.vapid_private };
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      const req = await buildPush(s.sub, message, vapid, 'mailto:our-home@example.com');
      const res = await fetch(req.endpoint, { method: 'POST', headers: req.headers, body: req.body });
      if (res.status === 404 || res.status === 410) await admin.from('push_subs').delete().eq('endpoint', s.endpoint); // phone unsubscribed
      else if (res.ok) sent++;
      else console.log('push failed', res.status, await res.text());
    } catch (e) { console.log('push error', String(e)); }
  }));
  return sent;
}

async function userFrom(req: Request) {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data?.user ?? null;
}
async function isMember(householdId: string, userId: string) {
  const { data } = await admin.from('members').select('user_id').eq('household_id', householdId).eq('user_id', userId).maybeSingle();
  return !!data;
}

/* ---------------- morning summary (worked out from the shared data) ---------------- */
const londonNow = () => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  return { hour: Number(parts.hour), today: `${parts.year}-${parts.month}-${parts.day}` };
};
const dayNum = (iso: string) => Math.floor(Date.parse(iso.slice(0, 10) + 'T12:00:00Z') / 86400000);
function addInterval(iso: string, value: number, unit: string) {
  const d = new Date(iso.slice(0, 10) + 'T12:00:00Z');
  if (unit === 'days') d.setUTCDate(d.getUTCDate() + value);
  else if (unit === 'weeks') d.setUTCDate(d.getUTCDate() + 7 * value);
  else { const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + value); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); }
  return d.toISOString().slice(0, 10);
}
async function summary(householdId: string, today: string) {
  const { data: rows } = await admin.from('records').select('kind,id,data').eq('household_id', householdId).eq('deleted', false);
  const by = (k: string) => (rows || []).filter((r) => r.kind === k).map((r) => r.data);
  const rooms = Object.fromEntries(by('room').map((r: any) => [r.id, r.name]));
  const due: string[] = [];
  by('task').forEach((t: any) => {
    const hist = (t.history || []).map((h: any) => h.at).sort();
    const last = hist[hist.length - 1];
    const next = last ? addInterval(last, Number(t.frequency?.value) || 1, t.frequency?.unit || 'weeks') : t.startDate;
    if (next && dayNum(next) <= dayNum(today)) due.push(`${t.name}${rooms[t.roomId] ? ' (' + rooms[t.roomId].toLowerCase() + ')' : ''}`);
  });
  const items = by('item');
  const stock = by('stock');
  const total = (id: string) => stock.filter((s: any) => s.itemId === id).reduce((a: number, s: any) => a + (Number(s.qty) || 0), 0);
  const low = items.filter((i: any) => !i.noSuggest && i.lastStockedAt && total(i.id) <= (Number(i.lowAt) || 0)).map((i: any) => i.name.toLowerCase());
  const useToday = Array.from(new Set(stock.filter((s: any) => s.expiry && dayNum(s.expiry) <= dayNum(today)).map((s: any) => (items.find((i: any) => i.id === s.itemId) || {}).name).filter(Boolean)));
  const plan = (rows || []).find((r) => r.kind === 'plan' && r.id === today);
  const lines: string[] = [];
  if (due.length) lines.push(`🧹 ${due.length === 1 ? 'Due' : due.length + ' due'}: ${due.slice(0, 4).join(', ')}${due.length > 4 ? '…' : ''}`);
  if (useToday.length) lines.push(`🥬 Use today: ${useToday.slice(0, 4).join(', ').toLowerCase()}`);
  if (low.length) lines.push(`🛒 Running low: ${low.slice(0, 5).join(', ')}`);
  if (plan?.data?.v?.name) lines.push(`🍝 Tonight: ${plan.data.v.name}`);
  return lines;
}
async function hourly() {
  const { hour, today } = londonNow();
  const { data: subs } = await admin.from('push_subs').select('*');
  const wanted = (subs || []).filter((s) => s.prefs?.daily !== false && Number(s.prefs?.hour ?? 8) === hour);
  const byHome: Record<string, any[]> = {};
  wanted.forEach((s) => { (byHome[s.household_id] ||= []).push(s); });
  let sent = 0;
  for (const [home, list] of Object.entries(byHome)) {
    const lines = await summary(home, today);
    if (!lines.length) continue;
    sent += await sendTo(list, { title: 'Good morning ☀️', body: lines.join('\n'), tag: 'daily-' + today, url: './#/' });
  }
  return sent;
}

/* ---------------- entry point ---------------- */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const body = await req.json().catch(() => ({}));
    if (body.action === 'hourly' || body.action === 'ping') {
      const { data } = await admin.from('push_config').select('cron_secret').eq('id', 1).maybeSingle();
      if (!data || req.headers.get('x-cron-secret') !== data.cron_secret) return json({ error: 'not allowed' }, 401);
      return json(body.action === 'ping' ? { pong: true } : { sent: await hourly() });
    }
    const user = await userFrom(req);
    if (!user) return json({ error: 'Please sign in' }, 401);
    if (body.action === 'key') {
      const cfg = await config();
      // Can the hourly timer get in? If "Verify JWT" is still on, Supabase blocks it before this code runs.
      let timerOk = false;
      try {
        const r = await fetch(`${SB_URL}/functions/v1/notify`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cron-secret': cfg.cron_secret }, body: JSON.stringify({ action: 'ping' }) });
        timerOk = r.ok && !!(await r.json()).pong;
      } catch (_) { timerOk = false; }
      return json({ publicKey: cfg.vapid_public, timerOk });
    }
    if (body.action === 'test') {
      const { data: subs } = await admin.from('push_subs').select('*').eq('user_id', user.id);
      return json({ sent: await sendTo(subs || [], { title: 'Our Home 🏡', body: 'Notifications are working!', tag: 'test', url: './#/settings' }) });
    }
    if (body.action === 'summary-now') {
      const { data: subs } = await admin.from('push_subs').select('*').eq('user_id', user.id);
      const lines = subs?.length ? await summary(subs[0].household_id, londonNow().today) : [];
      return json({ sent: await sendTo(subs || [], { title: 'Good morning ☀️ (preview)', body: lines.join('\n') || 'All clear: nothing due today.', tag: 'daily-preview', url: './#/' }) });
    }
    if (body.action === 'event') {
      const { household_id, kind, title, text, tag } = body;
      if (!household_id || !(await isMember(household_id, user.id))) return json({ error: 'not a member' }, 403);
      const { data: subs } = await admin.from('push_subs').select('*').eq('household_id', household_id).neq('user_id', user.id);
      const want = (subs || []).filter((s) => s.prefs?.[kind] !== false);
      return json({ sent: await sendTo(want, { title: String(title || 'Our Home').slice(0, 80), body: String(text || '').slice(0, 300), tag: String(tag || kind || 'event'), url: './#/' }) });
    }
    return json({ error: 'unknown action' }, 400);
  } catch (e) {
    console.log('notify error', String(e));
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
