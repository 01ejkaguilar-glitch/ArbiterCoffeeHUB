# Arbiter Pass Card Design Templates (CR80 · 300 DPI)

Transparent SVG tracing guides matching the system's live card (`ArbiterPassCard.tsx`) and 300-DPI PNG print exporter (`arbiterPassPrint.ts`).

## Files
- `arbiter-pass-front-template.svg` — Front face guide (`1011 × 638 px`, `85.6 × 53.98 mm`, `rx=38px` / `3.18 mm` corner radius).
- `arbiter-pass-back-template.svg` — Back face guide (`1011 × 638 px`) with perks area, `{{pass_number}}` box, and `{{qr_code}}` quiet-zone card.

## How to Use (Canva / Figma / Photoshop / Illustrator)
1. Create a **`1011 × 638 px`** canvas (sRGB, 300 DPI).
   - If your print shop requires 3 mm bleed, use `1083 × 710 px` and center the guide inside it (`+36 px` on each edge), extending only background artwork to the bleed edge.
2. Import the `.svg` file and lock it as your **top reference layer** (turn opacity down if helpful).
3. Design your artwork on the layers below it:
   - **Cyan outer line:** Final CR80 cut/trim boundary (`85.6 × 53.98 mm`).
   - **Green dashed line:** Safe margin (`48 px` / ~`4 mm`). Keep logos, borders, and text inside.
   - **Amber dashed boxes:** Live system data slots — leave clean, blank space here in your final export (do **not** bake sample names, pass numbers, or fake QR codes into the artwork).
4. **Hide/delete the guide layer** and export two lossless PNG files:
   - `arbiter-pass-front.png` (`1011 × 638 px`)
   - `arbiter-pass-back.png` (`1011 × 638 px`)

## Exact System Placeholders

| Placeholder | Side | Example | Box (`1011 × 638 px`) | Notes |
| --- | --- | --- | --- | --- |
| `{{member_name}}` | Front | `Eil John Kerby Aguilar` | `x: 72–560, y: 490–572` (`488×82 px`) | Auto-truncates past ~26 chars |
| `{{valid_until}}` | Front | `Dec 31, 2027` | `x: 590–940, y: 490–572` (`350×82 px`) | `MMM D, YYYY` format |
| `{{pass_number}}` | Back | `ARB-PASS-3Q5ABM37` | `x: 64–484, y: 488–562` (`420×74 px`) | Fixed 17-char uppercase monospace |
| `{{qr_code}}` | Back | Encodes `pass_number` | Card `x: 598–942, y: 120–512` · QR `296×296 px` | Keep solid light background; minimum `236×236 px` (`20×20 mm`) |
| `{{discount_percent}}` | Back | `5%` | Perks zone `x: 64–560, y: 72–456` | Optional — bake `5%` into artwork if fixed, or leave dynamic |
| `{{member_since}}` | Optional | `Dec 31, 2026` | Any slot you design | Optional, pulled from `approved_at` |

## Moving Boxes?
You can move any placeholder box to fit your custom layout — just share the blank `arbiter-pass-front.png` / `arbiter-pass-back.png` plus a quick mockup showing where you want each field and what text colors/fonts to use, and the web card and PNG print exporter can be aligned to match pixel-for-pixel.
