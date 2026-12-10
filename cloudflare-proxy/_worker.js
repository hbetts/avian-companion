// Cloudflare Pages front door for Betts' Birds.
// Some Ugandan ISPs (MTN/Airtel) can't resolve *.vercel.app, but *.pages.dev works,
// so bettsbirds.pages.dev relays every request to the real site on Vercel.
// Deploy: npx wrangler pages deploy cloudflare-proxy --project-name bettsbirds --branch main
const ORIGIN = "bettsbirds.vercel.app";

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const front = url.host;
    url.protocol = "https:";
    url.host = ORIGIN;

    const res = await fetch(new Request(url, request), { redirect: "manual" });

    // Keep redirects on this address instead of bouncing visitors to vercel.app.
    const loc = res.headers.get("location");
    if (!loc || !loc.includes(ORIGIN)) return res;
    const headers = new Headers(res.headers);
    headers.set("location", loc.replace(`//${ORIGIN}`, `//${front}`));
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  },
};
