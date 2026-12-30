// Vercel에는 Cloudflare 캐시 저장소가 없어 호출 통계를 기록하지 않음 (Cloudflare 주소에서는 그대로 확인 가능)
import { wrap } from './_vercel.js';
const msg = 'Vercel 서버에서는 호출 통계를 기록하지 않습니다. 통계는 Cloudflare 주소(cnecontract.pages.dev)의 설정 → 점검에서 확인하세요.';
export const { GET, OPTIONS } = wrap(async () => new Response(JSON.stringify({ ok: false, code: 'NOSTATS', msg }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } }));
