# ICSA landing page — design evaluation, attempt 1

## Overall verdict — NEEDS REVISION

The headline and house-and-bike mark clearly describe an indoor cycling studio. The current hero stretches across two viewport-height blocks, which crops the trainer photograph and hides the information strip below the fold. The mobile install option also needs a visible entry point.

| Criterion | Score | Status | Evidence |
| --- | --- | --- | --- |
| Design quality | 1/3 | Below threshold | The shared hero layout rule gives the statistics strip the dimensions of a second hero. The photograph no longer shows the trainer clearly in the initial desktop composition. |
| Originality | 2/3 | Pass | The house-and-bike symbol, indoor rider artwork, trainer-specific feature summaries and human/AI team give the page a distinct identity. |
| Craft | 1/3 | Pass | The display type and CTA hierarchy read well. At the tablet breakpoint the document is 774 pixels wide on a 768-pixel viewport. |
| Functionality | 1/3 | Pass | The studio link, privacy notice and FAQ are discoverable. An eligible mobile browser cannot expose the header install button because a mobile CSS rule suppresses it. |

## Priority fixes

1. Apply the hero’s minimum height, relative positioning and flex centering only to its main content wrapper. The current `.hero .wrap` selector overrides the short, absolutely positioned `.hero-stats` design at desktop, tablet and mobile widths. Give the main wrapper its own class, including in media queries.
2. Make installation reachable on narrow screens and in browsers with no installation prompt event. A mobile menu or footer action can offer either the supported browser prompt or platform-specific installation instructions.
3. Give the ticker container its own scroll boundary at tablet widths to avoid page-wide horizontal movement. Give the mobile header CTA sufficient width to keep its short label on one line.

## Browser evidence

A separate Edge context served the landing page from localhost and scrolled through the sections at each viewport size. Initial screenshots are stored in `output/playwright/icsa-1440.png`, `output/playwright/icsa-768.png` and `output/playwright/icsa-375.png`. Physical trainer interaction and installation on a device fall outside this design review.

**Direction for the next attempt:** Refine the existing design and recapture the same viewports.
