// API 호출 통계 (관리자 전용 화면용)
// - 나라장터 · 법제처에 실제로 요청한 횟수(up)와 저장본으로 바로 응답한 횟수(hit)를 날짜(한국시간)별로 셈
// - 저장 위치
//   1) Redis(Upstash) 연결 정보가 있으면 Redis에 저장 (Vercel Marketplace 연결 시 KV_REST_API_URL · KV_REST_API_TOKEN 자동 설정)
//      → Cloudflare에도 같은 두 값을 넣으면 두 서버 기록이 한곳에 합쳐짐
//   2) 없으면 Cloudflare 캐시에 날짜별 JSON으로 보관 (같은 데이터센터 기준 대략값)
// - 40일 보관
const KEEP_SEC = 40 * 86400;
const pend = {};
let chain = Promise.resolve();

export const kstDate = (ms = Date.now()) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const statKey = (d) => new Request('https://cne-stats.internal/day/' + d);
const redisKey = (d) => 'cne:stats:' + d;

export function redisConfig(env) {
  const url = env && (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL);
  const token = env && (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN);
  return url && token && /^https:\/\//.test(url) ? { url: String(url).replace(/\/+$/, ''), token: String(token) } : null;
}

// Upstash REST: 여러 명령을 한 번에 보냄
async function redis(cfg, cmds) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3000);
  try {
    const r = await fetch(cfg.url + '/pipeline', {
      method: 'POST',
      redirect: 'manual',
      signal: ctrl.signal,
      headers: { authorization: 'Bearer ' + cfg.token, 'content-type': 'application/json' },
      body: JSON.stringify(cmds),
    });
    if (r.status !== 200) throw new Error('redis ' + r.status);
    return await r.json();
  } finally { clearTimeout(timer); }
}

export function storeName(env) {
  if (redisConfig(env)) return 'redis';
  if (typeof caches !== 'undefined') return 'cloudflare';
  return '';
}

export function count(svc, op, kind) {
  const d = kstDate();
  const day = (pend[d] = pend[d] || {});
  const c = (day[svc + '|' + op] = day[svc + '|' + op] || { up: 0, hit: 0 });
  c[kind] = (c[kind] || 0) + 1;
}

// 쌓인 숫자를 응답이 끝난 뒤 저장소에 더해 둠 (같은 작업 공간 안에서는 차례로 처리)
export function flush(context) {
  const cfg = redisConfig(context && context.env);
  // 저장할 곳이 없으면 쌓아 두지 않음 (메모리만 차지하므로)
  if (!cfg && typeof caches === 'undefined') { for (const d of Object.keys(pend)) delete pend[d]; return chain; }
  chain = chain.then(async () => {
    for (const d of Object.keys(pend)) {
      const add = pend[d];
      delete pend[d];
      if (cfg) {
        const cmds = [];
        for (const [k, v] of Object.entries(add)) {
          if (v.up) cmds.push(['HINCRBY', redisKey(d), k + '|up', String(v.up)]);
          if (v.hit) cmds.push(['HINCRBY', redisKey(d), k + '|hit', String(v.hit)]);
        }
        if (!cmds.length) continue;
        cmds.push(['EXPIRE', redisKey(d), String(KEEP_SEC)]);
        await redis(cfg, cmds);
        continue;
      }
      const old = await caches.default.match(statKey(d));
      const cur = old ? await old.json().catch(() => ({})) : {};
      for (const [k, v] of Object.entries(add)) {
        const c = (cur[k] = cur[k] || { up: 0, hit: 0 });
        c.up += v.up || 0; c.hit += v.hit || 0;
      }
      await caches.default.put(statKey(d), new Response(JSON.stringify(cur), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${KEEP_SEC}` } }));
    }
  }).catch(() => {});
  if (context && context.waitUntil) context.waitUntil(chain);
  return chain;
}

export async function readDays(n, env) {
  const out = [];
  const dates = [];
  for (let i = 0; i < n; i++) dates.push(kstDate(Date.now() - i * 86400e3));
  const cfg = redisConfig(env);
  if (cfg) {
    const res = await redis(cfg, dates.map((d) => ['HGETALL', redisKey(d)]));
    dates.forEach((d, i) => {
      const flat = (res[i] && res[i].result) || [];
      const rows = {};
      for (let j = 0; j + 1 < flat.length; j += 2) {
        const f = String(flat[j]);
        const cut = f.lastIndexOf('|');
        const k = f.slice(0, cut), kind = f.slice(cut + 1);
        const c = (rows[k] = rows[k] || { up: 0, hit: 0 });
        if (kind === 'up' || kind === 'hit') c[kind] += Number(flat[j + 1]) || 0;
      }
      out.push({ date: d, rows });
    });
    return out;
  }
  if (typeof caches === 'undefined') return out;
  for (const d of dates) {
    const r = await caches.default.match(statKey(d));
    out.push({ date: d, rows: r ? await r.json().catch(() => ({})) : {} });
  }
  return out;
}
