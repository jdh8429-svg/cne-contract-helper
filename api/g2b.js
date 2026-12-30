import { onRequestGet } from '../functions/api/g2b.js';
import { wrap } from './_vercel.js';
export const { GET, OPTIONS } = wrap(onRequestGet);
