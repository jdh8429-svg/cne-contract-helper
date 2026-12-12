// 나라장터(조달청) OpenAPI 프록시
// - 인증키는 Cloudflare 환경변수 G2B_SERVICE_KEY 에만 둡니다 (브라우저에 노출되지 않음).
// - 허용된 서비스/오퍼레이션만 호출합니다.
// - 같은 조회는 10분간 캐시해 일일 호출 한도를 아낍니다.

const BASES = {
  bid: 'https://apis.data.go.kr/1230000/ad/BidPublicInfoService',
  cntrct: 'https://apis.data.go.kr/1230000/ao/CntrctInfoService',
  usr: 'https://apis.data.go.kr/1230000/ao/UsrInfoService02',
  ind: 'https://apis.data.go.kr/1230000/ao/IndstrytyBaseLawrgltInfoService',
  pre: 'https://apis.data.go.kr/1230000/ao/HrcspSsstndrdInfoService',
  intg: 'https://apis.data.go.kr/1230000/ao/CntrctProcssIntgOpenService',
  scsbid: 'https://apis.data.go.kr/1230000/as/ScsbidInfoService',
  shop: 'https://apis.data.go.kr/1230000/at/ShoppingMallPrdctInfoService',
  thng: 'https://apis.data.go.kr/1230000/ao/ThngListInfoService02',
};
const B4 = ['Thng', 'Cnstwk', 'Servc', 'Frgcpt'];

const OPS = {
  bid: [
    'getBidPblancListInfoCnstwk', 'getBidPblancListInfoServc', 'getBidPblancListInfoFrgcpt', 'getBidPblancListInfoThng',
    'getBidPblancListInfoThngBsisAmount', 'getBidPblancListInfoCnstwkBsisAmount', 'getBidPblancListInfoServcBsisAmount',
    'getBidPblancListInfoChgHstryThng', 'getBidPblancListInfoChgHstryCnstwk', 'getBidPblancListInfoChgHstryServc',
    'getBidPblancListInfoCnstwkPPSSrch', 'getBidPblancListInfoServcPPSSrch', 'getBidPblancListInfoFrgcptPPSSrch', 'getBidPblancListInfoThngPPSSrch',
    'getBidPblancListInfoLicenseLimit', 'getBidPblancListInfoPrtcptPsblRgn',
    'getBidPblancListInfoThngPurchsObjPrdct', 'getBidPblancListInfoServcPurchsObjPrdct', 'getBidPblancListInfoFrgcptPurchsObjPrdct',
    'getBidPblancListInfoEorderAtchFileInfo', 'getBidPblancListInfoEtc', 'getBidPblancListInfoEtcPPSSrch',
    'getBidPblancListPPIFnlRfpIssAtchFileInfo', 'getBidPblancListBidPrceCalclAInfo', 'getBidPblancListEvaluationIndstrytyMfrcInfo',
  ],
  cntrct: [
    'getCntrctInfoListThng', 'getCntrctInfoListThngDetail', 'getCntrctInfoListThngPPSSrch', 'getCntrctInfoListThngChgHstry', 'getCntrctInfoListThngDltHstry',
    'getCntrctInfoListCnstwk', 'getCntrctInfoListCnstwkServcInfo', 'getCntrctInfoListCnstwkPPSSrch', 'getCntrctInfoListCnstwkChgHstry', 'getCntrctInfoListCnstwkDltHstry',
    'getCntrctInfoListServc', 'getCntrctInfoListGnrlServcServcInfo', 'getCntrctInfoListTechServcServcInfo', 'getCntrctInfoListServcPPSSrch', 'getCntrctInfoListServcChgHstry', 'getCntrctInfoListServcDltHstry',
    'getCntrctInfoListFrgcpt', 'getCntrctInfoListFrgcptDetail', 'getCntrctInfoListFrgcptPPSSrch', 'getCntrctInfoListFrgcptChgHstry', 'getCntrctInfoListFrgcptDltHstry',
  ],
  usr: ['getDminsttInfo02', 'getPrcrmntCorpBasicInfo02', 'getPrcrmntCorpIndstrytyInfo02', 'getPrcrmntCorpSplyPrdctInfo02', 'getUnptRsttCorpInfo02'],
  ind: ['getIndstrytyBaseLawrgltInfoList'],
  // 사전규격: 검색조건 목록 + 규격서 의견
  pre: B4.flatMap((b) => [`getPublicPrcureThngInfo${b}PPSSrch`, `getPublicPrcureThngOpinionInfo${b}`]),
  // 계약과정 통합공개: 공고번호 하나로 발주계획~계약
  intg: B4.map((b) => `getCntrctProcssIntgOpen${b}`),
  // 낙찰정보: 최종낙찰 · 개찰결과 · 예비가격 · 개찰순위
  // 나라장터 쇼핑몰 품목정보: 상품 · 단가계약 품목 · 납품요구 · 특정품목 조달내역
  shop: ['getShoppingMallPrdctInfoList', 'getMASCntrctPrdctInfoList', 'getUcntrctPrdctInfoList', 'getThptyUcntrctPrdctInfoList', 'getDlvrReqInfoList', 'getDlvrReqDtlInfoList', 'getSpcifyPrdlstPrcureInfoList', 'getSpcifyPrdlstPrcureTotList'],
  // 물품목록정보: 품명 · 품목 · 소재지 · 품목 속성 · 분류 단위
  thng: ['getThngPrdnmLocplcAccotListInfoInfoPrdnmSearch02', 'getThngPrdnmLocplcAccotListInfoInfoPrdlstSearch02', 'getThngPrdnmLocplcAccotListInfoInfoLocplcSearch02', 'getPrdctIndvAtrbInfoList02', 'getPrdctClsfcNoUnit8Info02', 'getPrdctClsfcNoUnit10Info02', 'getThngGuidanceMapInfo02'],
  scsbid: B4.flatMap((b) => [`getScsbidListSttus${b}`, `getScsbidListSttus${b}PPSSrch`, `getOpengResultListInfo${b}`, `getOpengResultListInfo${b}PreparPcDetail`]).concat(['getOpengResultListInfoOpengCompt']),
};

import { count, flush } from '../_lib/stats.js';

// 날짜가 없는 조회: 잘 바뀌지 않는 데이터는 더 오래 캐시 (초)
//  업종 6시간 · 업체 기본정보 3일 · 물품분류 1일 · 공고번호로 찾는 낙찰/계약과정 1시간 · 납품요구 상세 1일
const CACHE_SECONDS = { ind: 21600, usr: 259200, thng: 86400, scsbid: 3600, intg: 3600, pre: 3600 };
const OP_SECONDS = { getDlvrReqDtlInfoList: 86400 };
const DAY = 86400;

// 한국시간 오늘 (YYYYMMDD)
const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
const ymdDays = (a, b) => (Date.UTC(+a.slice(0, 4), +a.slice(4, 6) - 1, +a.slice(6, 8)) - Date.UTC(+b.slice(0, 4), +b.slice(4, 6) - 1, +b.slice(6, 8))) / 864e5;

// 얼마 동안 '새 결과'로 볼지 (초)
// - 오늘이 들어간 기간: 10분
// - 지난 기간은 거의 바뀌지 않으므로 오래 보관: 1주 이내 1일, 그 이전 7일
// - 단, 공고일 기준 낙찰 결과는 개찰 뒤에 채워지므로 60일 이내는 6시간
export function freshSeconds(svc, op, sp) {
  const end = String(sp.get('inqryEndDate') || sp.get('inqryEndDt') || '').replace(/\D/g, '').slice(0, 8);
  if (end.length === 8) {
    const age = ymdDays(kstToday(), end);
    if (age <= 0) return 600;
    if (svc === 'scsbid' && sp.get('inqryDiv') === '1') return age <= 60 ? 6 * 3600 : 7 * DAY;
    return age <= 7 ? DAY : 7 * DAY;
  }
  return OP_SECONDS[op] || CACHE_SECONDS[svc] || 600;
}

const CODE_HINTS = {
  '03': '조회 결과가 없습니다.',
  '06': '날짜 형식이 올바르지 않습니다.',
  '07': '조회 기간 등 입력값 범위를 초과했습니다. 기간을 줄여 보세요.',
  '08': '필수 입력값이 빠졌습니다.',
  '11': '필수 입력값이 빠졌습니다.',
  '12': '해당 API 서비스가 없거나 주소가 바뀌었습니다.',
  '20': '이 API의 활용신청이 승인되지 않았습니다. 공공데이터포털에서 활용신청 상태를 확인하세요.',
  '22': '오늘 호출 한도를 초과했습니다. 내일 다시 시도하거나 운영계정을 신청하세요.',
  '30': '등록되지 않은 인증키입니다. 키 값 또는 승인 후 반영 대기(1~2시간)를 확인하세요.',
  '31': '인증키 사용기간이 만료되었습니다. 활용 연장신청이 필요합니다.',
  '32': '등록되지 않은 도메인/IP에서 호출했습니다.',
};

const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });

function findHeader(o, depth = 0) {
  if (!o || typeof o !== 'object' || depth > 4) return null;
  if ('resultCode' in o) return { code: String(o.resultCode), msg: o.resultMsg || '' };
  for (const k of Object.keys(o)) {
    const h = findHeader(o[k], depth + 1);
    if (h) return h;
  }
  return null;
}

export function normalize(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    // Cloudflare가 나라장터 서버에 연결하지 못했을 때 붙이는 응답 (예: 'error code: 522')
    const cf = String(text || '').trim().match(/^error code:\s*(\d{3,4})/i);
    if (cf) return { ok: false, code: 'UPSTREAM', msg: `나라장터 API 서버 연결이 잠시 지연되고 있습니다(${cf[1]}). 잠시 후 다시 시도하세요.`, raw: cf[0] };
    if (/<html/i.test(text)) {
      const title = (text.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || '';
      const body = text.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return { ok: false, code: 'HTML', msg: `공공데이터포털이 오류 페이지를 보냈습니다: ${(title + ' ' + body).trim().slice(0, 300)}` };
    }
    // XML 오류 응답 (인증키 오류 등은 type=json 이어도 XML로 올 수 있음)
    const pick = (tag) => (text.match(new RegExp('<' + tag + '>([^<]*)</' + tag + '>')) || [])[1];
    const code = pick('returnReasonCode') || pick('resultCode') || '';
    const msg = pick('returnAuthMsg') || pick('resultMsg') || pick('errMsg') || text.slice(0, 200);
    return { ok: false, code, msg: CODE_HINTS[code] || msg, raw: msg };
  }
  // 인증키 오류가 JSON으로 오는 경우 {"OpenAPI_ServiceResponse":{"cmmMsgHeader":{"returnReasonCode":"30",...}}}
  const cmm = data && data.OpenAPI_ServiceResponse && data.OpenAPI_ServiceResponse.cmmMsgHeader;
  if (cmm) {
    const code = String(cmm.returnReasonCode || 'AUTH');
    const msg = cmm.returnAuthMsg || cmm.errMsg || '인증 오류';
    return { ok: false, code, msg: CODE_HINTS[code] || msg, raw: msg };
  }
  const resp = data.response || data;
  const header = (resp && resp.header) || findHeader(data) || {};
  const code = String(header.resultCode ?? header.code ?? '00');
  // '03'(결과 없음)은 정상 결과로 취급 → 캐시되어 같은 조회를 반복 호출하지 않음 (예: 제재 이력 없는 업체)
  if (code === '03') return { ok: true, totalCount: 0, pageNo: 1, numOfRows: 0, items: [] };
  if (code !== '00') {
    return { ok: false, code, msg: CODE_HINTS[code] || header.resultMsg || header.msg || '오류가 발생했습니다.', raw: header.resultMsg || header.msg };
  }
  const body = (resp && resp.body) || {};
  let items = body.items;
  if (items && !Array.isArray(items)) items = items.item ?? [];
  if (items && !Array.isArray(items)) items = [items];
  if (!items || items === '') items = [];
  return {
    ok: true,
    totalCount: Number(body.totalCount || 0),
    pageNo: Number(body.pageNo || 1),
    numOfRows: Number(body.numOfRows || items.length),
    items,
  };
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const svc = url.searchParams.get('svc');
  const op = url.searchParams.get('op');

  if (!BASES[svc] || !OPS[svc].includes(op)) return json({ ok: false, msg: '허용되지 않은 요청입니다.' }, 400);
  const key = (env.G2B_SERVICE_KEY || '').trim();
  if (!key) return json({ ok: false, code: 'NOKEY', msg: 'G2B_SERVICE_KEY 환경변수가 설정되지 않았습니다. Cloudflare Pages 설정에서 인증키를 넣어 주세요.' }, 500);

  const qs = [];
  for (const [k, v] of url.searchParams) {
    if (k === 'svc' || k === 'op' || /^(serviceKey|ServiceKey|type)$/i.test(k)) continue;
    if (!/^[A-Za-z][A-Za-z0-9]{0,40}$/.test(k) || v.length > 300) continue;
    qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
  }
  if (!qs.some((p) => p.startsWith('numOfRows='))) qs.push('numOfRows=20');
  if (!qs.some((p) => p.startsWith('pageNo='))) qs.push('pageNo=1');
  qs.push('type=json');
  // 공공데이터포털 키: Decoding 키(원문)면 인코딩, Encoding 키(이미 % 포함)면 그대로 사용
  const encKey = key.includes('%') ? key : encodeURIComponent(key);
  const target = `${BASES[svc]}/${op}?ServiceKey=${encKey}&${qs.join('&')}`;

  // 캐시 (키를 제외한 우리 요청 주소 기준)
  // 나라장터 검색 API는 한 번에 7~20초가 걸리므로, 받아 둔 결과를 하루 동안 보관하고
  // 10분(업종 6시간)이 지난 결과는 일단 바로 돌려준 뒤 뒤에서 새로 받아 둠 (stale-while-revalidate)
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  // 캐시 규칙이 바뀌면 v 값을 올려 이전 캐시를 쓰지 않게 함
  const ck = new URL(url.toString()); ck.searchParams.set('_cv', '2');
  const cacheKey = new Request(ck.toString(), { method: 'GET' });
  const fresh = freshSeconds(svc, op, url.searchParams);
  const KEEP = Math.min(Math.max(DAY, fresh * 4), 30 * DAY);

  const get = async (u, ms = 45000) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const r = await fetch(u, { redirect: 'manual', signal: ctrl.signal, headers: { accept: 'application/json, application/xml, */*', 'user-agent': 'Mozilla/5.0 (compatible; cne-contract-helper)' } });
      // Cloudflare 실행 환경은 redirect:'error'를 지원하지 않아 'manual'로 받고, 리다이렉트(3xx)는 따르지 않고 실패로 처리
      if (r.status >= 300 && r.status < 400 || r.type === 'opaqueredirect') return { status: 502, text: 'error code: 502 (redirect blocked)' };
      return { status: r.status, text: await r.text() };
    } finally { clearTimeout(timer); }
  };
  // 나라장터에서 새로 받아 정리하고, 정상이면 캐시에 저장
  const refresh = async () => {
    let resp;
    count(svc, op, 'up');
    try {
      // 연결 지연(522 등) · 5xx · HTML 오류 페이지면: 같은 HTTPS 주소로 한 번 더 시도
      const bad = (r) => !r || r.status >= 500 || /^\s*error code:\s*5\d\d/i.test(r.text) || /<html/i.test(r.text);
      // 단, 실패가 빨리(12초 안에) 왔을 때만 다시 시도 → 느린 실패를 여러 번 기다리느라 화면이 오래 멈추지 않게
      const t0 = Date.now();
      resp = await get(target).catch(() => null);
      if (bad(resp) && Date.now() - t0 < 12000) {
        const alt = await get(target, 20000).catch(() => null);
        if (!bad(alt)) resp = alt;
      }
      if (!resp) throw new Error('no response');
    } catch (e) {
      return { ok: false, code: 'NETWORK', msg: '나라장터 API 서버가 응답하지 않습니다. 잠시 후 다시 시도하세요.' };
    }
    const result = normalize(resp.text);
    if (!result.ok && result.code === 'HTML') result.msg += ` (HTTP ${resp.status})`;
    if (result.ok && cache) {
      const stored = json(result, 200, { 'cache-control': `public, max-age=${KEEP}`, 'x-fetched-at': String(Date.now()), 'x-fresh': String(fresh) });
      await cache.put(cacheKey, stored);
    }
    return result;
  };

  // 점검용: _raw=1 이면 나라장터 원본 응답 앞부분을 그대로 보여줌 (인증키는 지움, 캐시 안 함)
  if (url.searchParams.get('_raw') === '1') {
    const target2 = target.replace(/&_raw=1/, '');
    let t = '';
    try { t = (await get(target2)).text; } catch (e) { t = 'NETWORK ' + e.message; }
    t = t.split(key).join('***').split(encKey).join('***');
    return new Response(t.slice(0, 3000), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  }

  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) {
      const age = (Date.now() - Number(hit.headers.get('x-fetched-at') || 0)) / 1000;
      const body = await hit.text();
      count(svc, op, 'hit');
      if (age < fresh) {
        flush(context);
        return new Response(body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, max-age=60', 'x-cache': 'fresh', 'x-fresh': String(Math.round(fresh - age)) } });
      }
      // 오래된 결과: 바로 돌려주고 뒤에서 새로 받아 둠 → 화면은 기다리지 않음
      context.waitUntil?.(refresh().catch(() => {}).then(() => flush(context)));
      return new Response(body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-cache': 'stale', 'x-age': String(Math.round(age)) } });
    }
  }

  const result = await refresh();
  flush(context);
  if (result.ok) return json(result, 200, { 'cache-control': 'private, max-age=60', 'x-cache': 'miss', 'x-fresh': String(fresh) });
  return json(result, result.code === 'NETWORK' ? 502 : 200);
}
