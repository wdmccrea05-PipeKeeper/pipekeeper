# CollectionKeeper release acceptance — January 2, 2027

## Candidate

Executable revision: dc54ecdf16f250804dd263f6936d4e733d6df2df (Base44 checkpoint 6b3919c4de8eace436fc1a9b). Builds below are for this revision. No production publication was performed. Browser QA was performed with Base44 test-data enabled on the development preview; records and labels created for these checks are synthetic and intentionally remain in the isolated test dataset. No collector production records or billing transactions were changed.

## Automated release checks

| Gate | Verified result |
|---|---|
| Vitest shard 1 | 820 tests, 51 files, exit 0 |
| Vitest shard 2 | 615 tests, 51 files, exit 0 |
| Vitest shard 3 | 639 tests, 50 files, exit 0 |
| Vitest shard 4 | 675 tests, 50 files, exit 0 |
| Vitest shard 5 | 737 tests, 50 files, exit 0 |
| Vitest shard 6 | 809 tests, 50 files, exit 0 |
| Total | 4,295 tests passed in 302 files |
| Production Vite build | Exit 0 |
| ESLint quiet | Exit 0 |
| Localization audit | Exit 0 at configured 2,666-finding threshold; 2,659 existing audit findings remain |

The test suite includes approval/cancel/stale-write handling, selected photo upload and persistence, entitlement/server gates, owner-scoped QR, report calculations and export, catalog review, canonical scarcity evidence, and localized interface labels. Passing the configured localization budget does not establish that every existing text in the product has a translation.

## Observed preview acceptance

- Bulk photo intake: real multi-group identification returned no candidate for synthetic illustrations; preserved both groups, exposed manual and retry paths, and did not invent a match. The manual fallback previously lost the submitted originals. Fixed selection and storage for quick confirmation and manual saving, across all item types, with schema-compatible canonical primary photo fields and safe retry. Saved one synthetic pipe and confirmed both original group photographs persisted and loaded on the detail page; the second group stayed available as a distinct review. A separate manual entry saved the visibly selected Billiard shape and standard-production classification. Synthetic blend inventory also persisted after a controlled quantity change. No private original was promoted to the shared catalog.
- Collection balancing: dedicated four-goal workflow loaded, generated a review, and offered zero unsubstantiated changes on sparse test evidence. Supporting Blend Coverage & Specialization Review opened with record coverage, missing evidence and clear read-only disclosures. Automated component and workflow tests exercised a non-empty approval, cancel-without-write, stale-selection rejection, exact confirmed patch and history. A positive proposal approval against the live test backend has not been exercised because the isolated records do not contain adequate documented evidence.
- Curator record audit: two actual questions initially misrouted to app instructions or omitted stored edition counts. Fixed with a fresh scoped pipe read, deterministic canonical scarcity/replacement calculation, exact-name matching and explicit no-change disclosure, and added the evidence to general chat prompt context. Repeated both prompts in preview: the 1-of-1 record returned Irreplaceable, the 16-of-125 record returned Hard, and the broad query also reported standard production with availability unverified. Specific request returned only the two named records and their direct record links.
- Catalogue: the existing 38 approved reference identities use cited, manually reviewed public factual manufacturer data. Test-data check completed, displayed provenance/verification date and linked an exact 2024 vintage reference: https://www.ridgewine.com/wines/2024-lytton-springs/ . No unapproved record correction was applied in this acceptance pass. The device-triggered periodic owned-record check is not unattended external source ingestion. External automated refresh and commercial artwork ingestion remain disabled pending documented source permissions; no assets were copied.
- QR: created private pipe and wine QR references in test data; resolved an opaque pipe reference to its exact record with the retained photos. The cross-module print sheet loaded five existing labels and allowed mixed pipe/wine selection. Printable sheet action was exercised; a native download event was not captured in the embedded editor. Physical print scaling, printer output and a real-device camera scan are not certified.
- Reporting: preview insurance report and actual standalone preview CSV and PDF downloads contained both 1-of-1/Irreplaceable and 16-of-125/Hard, with no invented estimates. Native export files were inspected: CSV 3,332 bytes, PDF 25,024 bytes (PDF-1.3); figures were synthetic. Supporting balancing report and fresh data rendering verified. Additional untranslated interface labels were corrected across all ten languages; the Insights story control is visible without hover.
- Phone/tablet/desktop: Base44 phone preset (approximately 375 CSS pixels) displayed the hub, four module home screens, Curator responses, reporting index and insurance report, grouped photo dialog and mixed-module label panel without horizontal page overflow. The same shared tools screen fit 768-pixel tablet and desktop preview. These are representative responsive checks, not every screen, device, operating system or accessibility configuration.
- Entitlement diagnostics: test instance showed one active subscription, no duplicate active owners and zero open entitlement-drift findings. The 22-feature policy matrix showed 15 enforced and 7 awaiting approval; no new gate was activated. Automated entitlement coverage passed. Actual paid checkout, store receipt lifecycle and full live role-by-role walkthrough have not been exercised in this acceptance cycle.

## Release disposition

Development candidate passes the executable automated gates and representative live development-preview workflows. Keep publication on hold for the remaining physical/native QR and device verification, live role-specific authorization and subscription verification without charging a real customer, and the post-publication production smoke test. External reference source ingestion remains deliberately disabled until the source permissions and adapters are approved. The 38-record reference catalogue is a verified pilot, not a comprehensive manufacturer database.
