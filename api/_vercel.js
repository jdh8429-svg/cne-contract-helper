// Vercel용 연결부: Cloudflare Pages Functions(functions/api/*)를 그대로 Vercel 함수로 실행
// - 환경변수: Vercel 프로젝트 설정의 G2B_SERVICE_KEY · LAW_OC · ADMIN_TOKEN
// - 캐시: Cloudflare Cache API 대신 Vercel CDN 캐시(s-maxage + stale-while-revalidate)
// - CORS: GitHub 주소(github.io) 화면에서만 응답을 읽을 수 있게 허용
// (파일 이름이 _ 로 시작하면 Vercel이 주소로 공개하지 않음)
const ORIGIN = 'https://jdh8429-svg.github.io';
const DAY = 86400;
const CORS = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'x-admin-token',
  'Access-Control-Expose-Headers': 'x-cache, x-fresh, x-age',
  'Access-Control-Max-Age': '86400',
};

// 정상 결과만 CDN에 보관할 기간(초) 계산. 0이면 보관하지 않음
export function cdnSeconds(res) {
  if (res.status !== 200) return 0;
  // 나라장터: 새로 받은 정상 결과에만 x-cache=miss, x-fresh=N 이 붙음
  if (res.headers.get('x-cache') === 'miss') return Number(res.headers.get('x-fresh')) || 0;
  // 법제처: 정상 결과에만 public, max-age=N 이 붙음
  const m = /public,\s*max-age=(\d+)/.exec(res.headers.get('cache-control') || '');
  return m ? Number(m[1]) : 0;
}

export function wrap(handler) {
  const GET = async (request) => {
    let res;
    // 응답 뒤에 할 일(통계 기록 등)은 모아 두었다가 응답 전에 최대 1.5초까지 기다림
    const later = [];
    try {
      res = await handler({ request, env: process.env, waitUntil: (p) => later.push(p) });
      if (later.length) await Promise.race([Promise.allSettled(later), new Promise((r) => setTimeout(r, 1500))]);
    } catch (e) {
      res = new Response(JSON.stringify({ ok: false, code: 'SERVER', msg: '서버 처리 중 오류가 발생했습니다. 잠시 후 다시 시도하세요.' }), { status: 500, headers: { 'content-type': 'application/json; charset=utf-8' } });
    }
    const out = new Response(res.body, { status: res.status, headers: res.headers });
    for (const [k, v] of Object.entries(CORS)) out.headers.set(k, v);
    const sec = cdnSeconds(res);
    if (sec > 0) {
      const keep = Math.min(Math.max(DAY, sec * 4), 30 * DAY);
      out.headers.set('Vercel-CDN-Cache-Control', `public, s-maxage=${sec}, stale-while-revalidate=${keep}`);
    } else {
      out.headers.set('Vercel-CDN-Cache-Control', 'no-store');
    }
    return out;
  };
  const OPTIONS = async (request) => {
    const ok = (request.headers.get('origin') || '') === ORIGIN;
    return new Response(null, { status: ok ? 204 : 403, headers: ok ? CORS : {} });
  };
  return { GET, OPTIONS };
}
