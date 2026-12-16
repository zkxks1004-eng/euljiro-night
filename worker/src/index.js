// 을지로 모임 투표 저장 — Cloudflare Worker + KV
// GET  /votes        → { voters: [{ name, r1, r2, at }] }
// POST /vote {name, r1, r2} → 같은 이름이면 덮어씀
// ?room=qa 는 QA 전용 방(실제 투표와 분리). DELETE /votes?room=qa 로 비움(실제 방은 못 지움)
const R1 = ['ilgwangsa', 'hoikwan', 'bluerooftown', 'sooksungdo', 'nockzi'];
const R2 = ['trois', 'sogyumo', 'jinndarle', 'wataru'];
const ORIGINS = ['https://zkxks1004-eng.github.io'];
const ROOMS = { '': 'votes', qa: 'votes:qa' };
const MAX = 20;

function cors(req) {
  const o = req.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
  };
}

async function load(env, key) {
  const v = await env.VOTES.get(key, 'json');
  return Array.isArray(v) ? v : [];
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const h = cors(req);
    if (req.method === 'OPTIONS') return new Response(null, { headers: h });
    const room = url.searchParams.get('room') || '';
    const KEY = ROOMS[room];
    if (!KEY) return Response.json({ error: '방' }, { status: 400, headers: h });
    if (url.pathname === '/votes' && req.method === 'DELETE' && room === 'qa') {
      await env.VOTES.delete(KEY);
      return Response.json({ ok: true }, { headers: h });
    }
    if (url.pathname === '/votes' && req.method === 'GET') {
      return Response.json({ voters: await load(env, KEY) }, { headers: h });
    }
    if (url.pathname === '/vote' && req.method === 'POST') {
      let b;
      try { b = await req.json(); } catch { return Response.json({ error: '형식' }, { status: 400, headers: h }); }
      const name = String(b.name || '').trim().slice(0, 10);
      if (!name || !R1.includes(b.r1) || !R2.includes(b.r2)) {
        return Response.json({ error: '값' }, { status: 400, headers: h });
      }
      const list = (await load(env, KEY)).filter((x) => x.name !== name);
      if (list.length >= MAX) return Response.json({ error: '가득' }, { status: 409, headers: h });
      list.push({ name, r1: b.r1, r2: b.r2, at: new Date().toISOString() });
      await env.VOTES.put(KEY, JSON.stringify(list));
      return Response.json({ ok: true, voters: list }, { headers: h });
    }
    return Response.json({ error: '없음' }, { status: 404, headers: h });
  },
};
