// Stage 4: /llms-full.txt, see components/seo/llms.ts.
import type { APIRoute } from 'astro';
import { llmsFullTxt } from '../components/seo/llms';

export const prerender = true;
export const GET: APIRoute = () => new Response(llmsFullTxt(), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
