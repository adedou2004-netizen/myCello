# myCello

myCello is my personal collection of small apps designed to be used directly on my cell phone.

Each app is something I have developed for my own daily use. The goal is simple: each app should have an easy web address that I can open from my phone and add to my Home screen like a regular app.

## Apps

- Mandarin 200 — daily practice for learning and writing 200 useful Mandarin Chinese characters.
- Radicals 60 — planned app for learning the 60 most useful Chinese radicals and common vocabulary built with them.

More private-use cell-phone apps can be added here over time.

- Mandarin phone app — Today, Lessons, Capture, My Words and Quiz.
- Local Mandarin administration — install the private snapshot and configure the Supabase Secret key once, then run `npm run admin` and open `http://127.0.0.1:8765/`. See the [local setup instructions](mandarin/docs/ARCHITECTURE.md#run).

## Cloudflare Pages

Use the repository root and no framework preset. Set the build command to `npm run build` and the build output directory to `out`. Use Node.js 22. The build uses only Node's standard library, so the Pages build can skip dependency installation with `SKIP_DEPENDENCY_INSTALL=1`. [Cloudflare Pages build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/) · [Build image settings](https://developers.cloudflare.com/pages/configuration/build-image/)

The generated site serves the Mandarin learner app at `/`. The source app remains available at `/myCello/mandarin/` on GitHub Pages. The production Cloudflare build includes the existing-account callback for `https://mylexigomandarin.mamielemonde.com/`. The account profile runs only on that exact origin and provides queue preview and receipt status for the approved account. Registration and hosted queue processing stay disabled. [Hosted rollout record](mandarin/docs/HOSTED_DICTIONARY_ROLLOUT_RECORD.md)

Start with the [Mandarin documentation index](mandarin/docs/README.md). Current Mandarin requirements, architecture and checks are in [mandarin/docs/PRODUCT_REQUIREMENTS.md](mandarin/docs/PRODUCT_REQUIREMENTS.md), [ARCHITECTURE.md](mandarin/docs/ARCHITECTURE.md) and [TEST_PLAN.md](mandarin/docs/TEST_PLAN.md).
