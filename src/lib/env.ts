// The few switches the site reads from the environment. All of them are off unless set.
//   VERCEL         set by Vercel on its builds.
//   SITE_LIVE      1 on the build that serves www.ridex.ro: pages may then say "index" (see Seo.astro).
//   BREVO_API_KEY  set: forms really send (see pages/api/inbox.ts); unset: nothing leaves the site.
// Pages are prerendered, so they read these at build time; only /api/inbox/ reads them per request.
const on = (v: string | undefined) => /^(1|true|yes|da)$/i.test((v ?? '').trim());

export const onVercel = !!process.env.VERCEL;
export const siteLive = on(process.env.SITE_LIVE);
export const brevoOn = !!process.env.BREVO_API_KEY;
/** True only on a local build where form entries go to test-inbox/: the pages then say so. */
export const localTest = !onVercel && !siteLive && !brevoOn;
