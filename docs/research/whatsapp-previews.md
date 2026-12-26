# WhatsApp checkout links and link previews

Checked 27 December 2026 by one research agent. A planned second check of these claims did not run, so open the source before you rely on one. **Key** marks a fact that would change the design if it were wrong.

## Summary

Use https://wa.me/<digits>?text=<encoded text>. Links with a phone number still work now that usernames are rolling out. WhatsApp publishes no length limit for this text. Keep the whole encoded URL under 2,000 characters: about 24 English cart lines, 12 in Urdu or 8 in Hindi. The wa.me redirect turns emoji into "�", so leave them out.

Link previews need Open Graph tags in the HTML the server sends. Apple says its previews never run JavaScript, and a 2023 study of 105 messengers did not see WhatsApp or Telegram run it. WhatsApp wants an image under 600 KB and at least 300 px wide.

A plain React SPA on Workers can do worse than a generic preview: on Cloudflare's current React starter, simulated crawlers got a 404 for a product URL. Cloudflare documents the fix: run the Worker first on those routes and add the tags with HTMLRewriter. Each full page load then costs one Worker request and about two D1 rows. Server-rendering React costs the same requests, but typically 10–20 ms of CPU against the free plan's 10 ms limit.

The free WhatsApp Business app already offers a 500-item catalog and a cart sent as a message.

## Recommendation

Keep the React/Vite SPA, add one Worker route, and skip server-rendering frameworks for v0.1.

1. Set run_worker_first to "/", "/products/*" and "/api/*". Put default og: tags in index.html and fill them from D1 for every visitor, not only bots. Leave Workers Cache off: it makes static files count against the 100,000 daily requests.
2. Have the MCP product tool warn when an image is over 600 KB or under 300 px wide.
3. Send plain text: items, total, then blank Name, Phone and Address lines, since customers with usernames can hide their number. Customers can edit the text, so the merchant confirms the total. Leave out the store URL the brief asks for until it is tested: one user's Mac app kept only the link and lost the rest.
4. Add a "Copy order" button for desktop customers and links over 2,000 characters.
5. Say in the README that a merchant whose customers all use WhatsApp may only need the free catalog. A storefront adds a public page search engines can index, product previews, the merchant's own domain and no item approval.

Before release, test a 20-line order on iPhone, Android, WhatsApp Web, Windows and Mac.

## Facts

- **Key.** WhatsApp's documented click-to-chat link is https://wa.me/<number>?text=<URL-encoded text>, where the number is in full international format without a plus sign, brackets, dashes or leading zeros. ([source](https://faq.whatsapp.com/425247423114725/?cms_platform=iphone&locale=en_US), high confidence)
- WhatsApp's number format has two country exceptions: Argentine numbers need a 9 after country code 54 and must drop the 15 prefix, and Mexican numbers need a 1 after country code 52. ([source](https://faq.whatsapp.com/1294841057948784/?cms_platform=android&locale=en_US), high confidence)
- In a desktop browser a wa.me link redirects to a WhatsApp page offering "Open app", "Continue to WhatsApp Web" and a download link, so a customer without the app has to log in to WhatsApp Web by scanning a QR code with their phone. ([source](https://api.whatsapp.com/send/?phone=15551234567&text=Hello&type=phone_number&app_absent=0), high confidence)
- **Key.** The wa.me redirect replaces emoji in the prefilled text with the character U+FFFD (�), while Arabic, Urdu, Hindi, Bengali, Chinese, accented letters, line breaks and currency signs such as ₹ and € come through unchanged. ([source](https://wa.me/15551234567?text=Order%20%F0%9F%9B%92%20caf%C3%A9%20%E2%82%B9500), high confidence)
- **Key.** The only message-length limit WhatsApp publishes for its chat links is 140 characters for the default message on a Business app short link or QR code, and its click-to-chat pages state no limit for the ?text= parameter. ([source](https://faq.whatsapp.com/626715729240313/?cms_platform=android&locale=en_US), high confidence)
- **Key.** Chrome on Windows silently dropped links to external apps longer than 2,048 characters until version 141 lifted the cap in 2025, which matches the 2,057-character URL limit a Stack Overflow user measured in 2021 when opening the WhatsApp desktop app. ([source](https://github.com/chromium/chromium/commit/7373ed96216b427c3acbde8e39e3d3e972e18c18), high confidence)
- **Key.** A 2,000-character wa.me URL holds about 24 cart lines like "2 x Blue Cotton T-Shirt (M) @ $12.00 = $24.00", but only about 12 with Urdu product names and 8 with Hindi ones, because each of those letters takes 6 or 9 characters once encoded. ([source](https://faq.whatsapp.com/5913398998672934/?locale=en_US), high confidence)
- **Key.** WhatsApp usernames, announced on 29 June 2026 and still rolling out gradually, add a wa.me/<username> link, and WhatsApp says customers can still contact a business by its phone number. ([source](https://faq.whatsapp.com/1131753190029163/?cms_platform=android&locale=en_US), high confidence)
- **Key.** A customer who has adopted a WhatsApp username can message a business without the business ever seeing their phone number, so an order message has to ask for it. ([source](https://faq.whatsapp.com/1131753190029163/?cms_platform=android&locale=en_US), high confidence)
- **Key.** In one user's tests from October 2026, WhatsApp for Mac 26.40.77 kept only the link and dropped the rest of a prefilled message when it contained an HTTPS link with a path on a real domain, while WhatsApp Web kept the full text. ([source](https://github.com/orgs/community/discussions/211178), low confidence)
- **Key.** For a WhatsApp preview, og:title, og:description and og:url must be non-empty inside a <head> that falls in the first 300 KB of the HTML, and og:image should be an absolute URL to a file under 600 KB, at least 300 px wide and no wider than 4:1. ([source](https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews), high confidence)
- **Key.** A peer-reviewed study that sent test links through 105 messaging services in 2023, including WhatsApp and Telegram, saw the page's JavaScript run for only four of them: Lark, LinkedIn, TamTam and OK. ([source](https://petsymposium.org/popets/2024/popets-2024-0099.pdf), high confidence)
- **Key.** Apple states that link previews in Messages do not run JavaScript, so the tags must be in the served HTML, and it caps the page at 1 MB and recommends preview images at least 900 px wide. ([source](https://developer.apple.com/documentation/technotes/tn3156-create-rich-previews-for-messages), high confidence)
- Meta's FacebookExternalHit crawler builds previews for links shared on Facebook, Instagram and Messenger, reads Open Graph tags only in the first 1 MB of the page, and requires images of at least 200 x 200 px and at most 8 MB, with 1200 x 630 px recommended. ([source](https://developers.facebook.com/documentation/sharing/webmasters/web-crawlers), high confidence)
- **Key.** Cloudflare's own SPA-shell example documents the fix: run the Worker first on page routes and use HTMLRewriter to insert Open Graph tags into the static index.html, with no server-rendering framework. ([source](https://developers.cloudflare.com/workers/examples/spa-shell/), high confidence)
- **Key.** On 26 December 2026 Cloudflare's live React starter (single-page-application mode, no run_worker_first) answered a product-style URL with 404 for requests using WhatsApp, Telegram, iMessage and Facebook crawler user agents, but with the 200 HTML shell when the browser header Sec-Fetch-Mode: navigate was sent. ([source](https://react-starter-template.templates.workers.dev/products/blue-mug), high confidence)
- **Key.** Every request to a route listed in run_worker_first invokes the Worker, and once the free daily quota is used up those routes return 429 instead of falling back to the static file. ([source](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), high confidence)
- **Key.** Cloudflare's free plan includes 100,000 Worker requests and 5 million D1 rows read per day, and requests for static assets are free and unlimited. ([source](https://developers.cloudflare.com/workers/platform/pricing/), high confidence)
- **Key.** Cloudflare's free plan allows 10 ms of CPU time per request, and Cloudflare says an average Worker uses about 2.2 ms while server-side rendering typically uses 10–20 ms. ([source](https://developers.cloudflare.com/workers/platform/limits/), high confidence)
- **Key.** Turning on Cloudflare's Workers Cache makes every request to the Worker billable, including static asset requests that are normally free, so on the free plan it would use up the 100,000 daily requests faster. ([source](https://developers.cloudflare.com/workers/cache/), high confidence)
- The free WhatsApp Business app lets a merchant list up to 500 items that customers browse inside WhatsApp, but each item is shown only after WhatsApp approves it. ([source](https://whatsappbusiness.com/resources/resource-library/whatsapp-business-app-resources-whatsapp-business-catalog/), high confidence)
- WhatsApp is removing order tools (the Orders tab, order status, accepting or declining carts) from the Business app from 15 November 2026, but customers can still browse the catalog and send carts as messages. ([source](https://faq.whatsapp.com/945451233102323/?locale=en_US), high confidence)
- A search-engine-indexable WhatsApp web page that shows the catalog is reserved for verified businesses with a Meta Verified or Meta One subscription, while other businesses get a web page with only their name and profile picture. ([source](https://faq.whatsapp.com/3240917596147164/?locale=en_US), high confidence)
- WhatsApp's Business Messaging Policy applies to the WhatsApp Business App and bans using it to sell or promote alcohol, tobacco, drugs, medical and healthcare products, firearms, live animals other than livestock and adult products, whatever licences the merchant holds. ([source](https://whatsappbusiness.com/policy/), high confidence)
- WhatsApp's Business Messaging Policy makes the merchant solely responsible for sales terms and taxes, requires a published privacy policy, and forbids asking customers to share full payment card or ID card numbers in chat. ([source](https://whatsappbusiness.com/policy/), high confidence)

## Comparison

| Option | Change to a React/Vite app | Worker requests | CPU against the free 10 ms limit | Shared product link |
| --- | --- | --- | --- | --- |
| Static SPA, Cloudflare's starter config | None | 0 for the HTML; API calls only | None for the HTML | 404 for simulated crawlers in my test |
| Static SPA with `run_worker_first: ["/api/*"]` | One config line | 0 for the HTML; API calls only | None for the HTML | Same generic preview for every product |
| **HTMLRewriter, with `run_worker_first` on `/` and `/products/*`** | One config line, default tags in `index.html`, one Worker route; React code unchanged | 1 per full page load; in-app navigation costs only its API calls | Not measured; Cloudflare's average Worker is about 2.2 ms | Correct |
| React Router 8.5.5, framework mode | Move routes and data loading into the framework; no `window` or `localStorage` during first render, which affects the cart | 1 per full page load, plus data requests on in-app navigation | Typically 10–20 ms for server rendering, per Cloudflare | Correct |
| TanStack Start 1.170.3 | Same kind of move; tags come from each route's `head()` | Same as React Router | One free-plan app: median 10 ms, p95 66 ms, no limit errors in 7 days ([third-party](https://zenn.dev/honeymarron/articles/nextjs-to-tanstack-start-cloudflare-workers?locale=en), Nov 2026) | Correct |
| Astro 7.5.3 with @astrojs/cloudflare 15.0.0 | Rewrite pages as `.astro`, keep the cart as a React island, set `prerender = false` on product pages | 1 per page view | Not measured | Correct |
| Hono 5.0.6 JSX | Write the pages again as server templates; a React storefront template cannot be reused as is | 1 per page view | Not measured | Correct |

D1 cost is the same for every option: about 2 rows per product page (the product by unique slug, plus store settings).

Rough capacity, by arithmetic: at two Worker requests per page view (HTML plus one API call), 100,000 requests a day is about 50,000 page views. A home page that reads 100 products and one settings row uses 101 rows, so 5 million rows a day is about 49,500 home-page loads.

## Snippets

**wrangler.jsonc: run the Worker first on the pages people share. Needs Wrangler 4.20.0+ or @cloudflare/vite-plugin 1.7.0+.** ([source](https://developers.cloudflare.com/workers/static-assets/binding/#run_worker_first))

~~~
{
  "name": "my-store",
  "main": "worker/index.ts",
  "compatibility_date": "2026-12-26",
  "assets": {
    "binding": "ASSETS",
    "not_found_handling": "single-page-application",
    // Listing only "/api/*" would give every product the same generic preview.
    "run_worker_first": ["/", "/products/*", "/api/*"]
  }
  // Add the D1 binding here. The Cloudflare Vite plugin sets "directory" itself.
}
~~~

**Worker route that fills the Open Graph tags. Adapted from Cloudflare's SPA-shell example; syntax-checked only, not run.** ([source](https://developers.cloudflare.com/workers/examples/spa-shell/))

~~~
// index.html must already contain <title> and default og:title, og:description, og:url and og:image tags.
async function productPage(request: Request, env: Env, slug: string): Promise<Response> {
  const { origin } = new URL(request.url);
  const [shell, product] = await Promise.all([
    env.ASSETS.fetch(new URL("/", origin)), // "/index.html" would answer 307 to "/"
    env.DB.prepare(
      "SELECT name, description, image_url FROM products WHERE slug = ?1 AND published = 1",
    )
      .bind(slug)
      .first<{ name: string; description: string | null; image_url: string | null }>(),
  ]);
  if (!product) return new Response(shell.body, { status: 404, headers: shell.headers });

  const tags: Record<string, string> = {
    "og:title": product.name,
    "og:description": (product.description || product.name).slice(0, 160), // must not be empty
    "og:url": `${origin}/products/${slug}`,
    "og:image": product.image_url || `${origin}/share-default.jpg`, // absolute URL, under 600 KB
  };

  return new HTMLRewriter()
    .on("title", { element(el) { el.setInnerContent(product.name); } })
    .on('meta[property^="og:"]', {
      element(el) {
        const value = tags[el.getAttribute("property") ?? ""];
        // setAttribute escapes double quotes. Cloudflare's sample appends raw HTML, which does not.
        if (value) el.setAttribute("content", value);
      },
    })
    .transform(shell);
}
~~~

**Order link with number, emoji and length checks. Logic tested as plain JavaScript against the live wa.me redirect.** ([source](https://faq.whatsapp.com/1294841057948784/?cms_platform=android&locale=en_US))

~~~
// Keep digits only. Reject local formats such as 0300 1234567.
// WhatsApp's country rules: Argentina is 54 9 <area><number> without the 15; Mexico is 52 1 <number>.
export function whatsappNumber(input: string): string {
  const digits = input.replace(/[^\d+]/g, "").replace(/^(\+|00)/, "");
  if (!/^[1-9]\d{7,14}$/.test(digits)) throw new Error("Enter the full international number");
  return digits;
}

// wa.me turns emoji into U+FFFD, so remove them (product names may contain some).
const EMOJI = /[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Regional_Indicator}\u{FE0F}\u{20E3}]/gu;

export function orderLink(number: string, message: string): string | null {
  const url = `https://wa.me/${number}?text=${encodeURIComponent(message.replace(EMOJI, ""))}`;
  return url.length <= 2000 ? url : null; // null: offer "Copy order" instead
}
~~~

## Still open

- What is the real limit for prefilled text on iPhone, Android and WhatsApp Web? I found no official or measured figure. WhatsApp's wa.me server accepted a 64,000-character text in my test and dropped the connection at 66,000, so any lower limit is in the browser or the app. Test 10, 20 and 50-line orders on real devices.
- Does the Mac text loss affect our store's links, and does it also happen on iPhone, Android or Windows? It is one user's report, and I found no comment from WhatsApp.
- Do emoji survive on phones with the app installed? Apple's and Google's app-link records list both wa.me and api.whatsapp.com for WhatsApp, so the phone may open the app without following the redirect that breaks emoji. I could not test on a device.
- Does Meta's crawler run JavaScript? Meta's docs do not say, for WhatsApp or for Facebook. For Facebook and Instagram the evidence conflicts: the Next.js docs say facebookexternalhit cannot, while two 2020 studies (NDSS and mysk.blog) got JavaScript to run on Facebook's and Instagram's preview servers. Putting the tags in the HTML avoids the question.
- Which image formats does WhatsApp accept, and what happens above 600 KB? Neither is documented, and WhatsApp's own example uses an SVG. JPEG or PNG is the safer choice, because Meta lists only jpeg, gif and png for Facebook.
- Do the real WhatsApp, Telegram and iMessage fetchers send Sec-Fetch-Mode: navigate? I only simulated their user agents. Listing the page routes in run_worker_first makes the answer irrelevant.
- Does wa.me/<username>?text= prefill the message in the apps? The redirect passes both values on, but WhatsApp does not document the combination.
- How much CPU time does the HTMLRewriter route use on the free plan? I found no measurement. Check the CPU time in Workers Logs after the first deploy.
- What are Telegram's own preview and image rules? telegram.org was unreachable from my network, and searches found no official statement.
- Does Meta treat links on shared *.workers.dev hostnames as spam? I found no evidence either way. Check a deployed store in Meta's Sharing Debugger before launch.
