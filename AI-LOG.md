# AI Usage & Asset Disclosure Log — DEAD AIR (404)

This log records each development phase, the AI tool used, and its exact contribution, in accordance with the haX.baby 404 Hackathon rules.

## Phase 0 — Grounding & Architecture
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Restated hard gates, scoring rubric, file architecture, and sensible defaults; initialized git repository (`main`), `.gitignore`, and this disclosure log.
- **Human Review / Verification**: Local environment checked (Node v22.17.0, Python 3.14.3 with fonttools, Chrome installed).

## Phase 1 — Deploy Skeleton & True 404 Verification
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Created minimal `index.html` (200 Station Index) and `404.html` (with absolute `/` Home link), configured `netlify.toml` and `wrangler.jsonc` (`not_found_handling = "404-page"`, `.assetsignore`), and wrote `scripts/dev-server.mjs` to test true HTTP 404 responses locally.
- **Human Review / Verification**: Pending live Netlify/Cloudflare account deploy; verified locally via `curl -I` on `/`, `/ghost`, `/deep/lost/page`, and `/a/b/c?x=1`.

