# Task 12 bundled image provenance ledger

Every non-product raster image or non-hand-authored image asset bundled with a Task 12 design in `src/themes/` must be listed here before merge. Product photography rendered from models (`card.image`, `model.heroImage`, `model.images`) is **not** listed here — it comes from the store's media library / existing demo catalog (`docs/demo-assets.md` and `docs/demo-assets.json`).

## Rules (from `docs/designs/README.md`)

1. Only images needed beyond model-driven product photos and original CSS/SVG shapes belong here. Prefer zero bundled raster images.
2. Generation/source order:
   - **First:** original generation via **Neon `gemini-nano-banana-3`**. Record `Neon gemini-nano-banana-3` and a concise prompt summary (never keys, tokens or endpoint secrets).
   - **Fallback only:** Pexels under the [Pexels License](https://www.pexels.com/license/). Record exact Pexels photo page URL, photographer name and license URL. Never hotlink Pexels CDN URLs in CSS/templates.
   - **Never:** ChatGPT / OpenAI image generation (GPT-image, DALL·E, etc.), scraped images from reference stores/themes, or images with logos/trademarks/uncleared likenesses.
3. Store optimized files inside `src/themes/<id>/` and reference them from `tokens.css` with relative `url()` (so they download only when that design is active). No `<style>` blocks in templates (`theme:check` fails).
4. Compute SHA-256 of the final committed file (`sha256sum <file>`) after optimization and record dimensions and byte size. Never modify `public/demo-products/` or `docs/demo-assets.*` for Task 12 decorative assets.

## Ledger

| Theme `id` | Bundled path | Source (Neon `gemini-nano-banana-3` prompt summary, or exact Pexels photo URL + photographer) | License / model | Date | Dimensions & bytes | SHA-256 |
| --- | --- | --- | --- | --- | --- | --- |
| _(none yet)_ | | | | | | |

## Self-hosted font notes (non-image assets reference)

Fonts are not raster images and belong in `THIRD_PARTY_NOTICES.md` with `fonts/OFL.txt` next to the font files, as `runway` and `lab` already do. If a design self-hosts OFL fonts, also list them briefly here for reviewer convenience (family, version, source repo URL, license `OFL-1.1`, weight files).

- Stillwell uses [Instrument Serif](https://github.com/Instrument/instrument-serif) 6.0.1 from Fontsource, Latin regular and italic 400.
- Dotparade uses [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) 6.0.3 from Fontsource, Latin variable.
- Both use [DM Sans](https://github.com/googlefonts/dm-fonts) 6.0.2 from Fontsource, Latin variable. All three families are OFL-1.1. Each design includes its own licence files.
