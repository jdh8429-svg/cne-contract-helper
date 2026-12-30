import { onRequestGet } from '../functions/api/law.js';
import { wrap } from './_vercel.js';
export const { GET, OPTIONS } = wrap(onRequestGet);
