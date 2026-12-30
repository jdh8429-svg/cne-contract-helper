// 관리자 전용 호출 통계 (Vercel: Upstash Redis에 기록된 값)
import { onRequestGet } from '../functions/api/stats.js';
import { wrap } from './_vercel.js';
export const { GET, OPTIONS } = wrap(onRequestGet);
