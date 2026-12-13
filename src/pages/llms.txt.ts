// Stage 4: /llms.txt, see components/seo/llms.ts.
import type { APIRoute } from 'astro';
import { llmsTxt } from '../components/seo/llms';

export const prerender = true;
export const GET: APIRoute = () => new Response(llmsTxt(), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
