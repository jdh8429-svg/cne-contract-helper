import { onRequestGet } from '../functions/api/health.js';
import { wrap } from './_vercel.js';
export const { GET, OPTIONS } = wrap(onRequestGet);
