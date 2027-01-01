# Shared commercial reference catalog — roadmap
Approved direction, 2026-12-31: efficiently reuse verified product information across CollectionKeeper. This is a collection-management reference, not a shopping, consumption, or acquisition recommendation system.

## Existing implementation audit
- TobaccoLogoLibrary stores brand/blend image references, including custom uploads. It is not an authoritative product identity registry.
- TobacconistKnowledge stores topic-level observations; it is not a verified, edition-specific specification database.
- src/components/identify/upcLookup.js currently calls trackedInvokeLLM with internet context for each barcode lookup.
- src/components/identify/imageLookup.js sends photos for identification and searches for product details; it cannot eliminate image recognition when the product identity is unknown.
- The Pipe, TobaccoBlend, Bottle, Cigar, and Wine tables represent users' collections, not public product master records. Do not promote personal records, purchase history, photos, notes, preferences, or condition observations into the shared catalog automatically.

## Product identity and provenance
- One canonical product record per documented commercial variant. Distinguish pipe model/shape code/size/edition, blend packaging/edition, spirit expression/ABV/volume/batch, cigar line/vitola/edition, and wine producer/cuvée/vintage/bottle format. Do not treat a maker name, shared description, or similar photo as exact identity.
- Separately model barcode, SKU and source-record identifiers as typed aliases; multiple products matching an alias are ambiguous, not an automatic selection. Normalize GTIN with checksum and preserve leading zeroes. A vintage or limited edition distinction must not silently collapse.
- Store structured factual claims with source identity, verified date, method, licensing/usage status, and units. Unknown values remain absent. Conflicts trigger review; never use an AI result as a verified fact merely because it has high confidence.
- Shared records are independent of collector records. When a collector chooses a verified catalog result, offer field-by-field prefill; never overwrite an existing personal measurement, condition, purchase cost or preference without clear approval.
- Images: store only authorized assets. Store one asset per content hash/edition as applicable, metadata and rights per image; use separate thumbnail/display versions and object storage, not base64/blobs in product rows. Preserve personal photos separately. Prefer text-only references before licensed images are available.

## Query and credit strategy
1. First try exact indexed identifiers and canonical variant keys. Fetch bounded pages; never load a whole catalog in the client.
2. For typed partial names, search normalized maker/name/variant fields; surface candidates and ask the collector to confirm ambiguity.
3. Only when verified data is missing or expired, use an existing lookup/integration. Cache approved factual results; unverified lookups are private temporary suggestions pending a separate review. Negative-cache only a temporary miss, not a permanent product nonexistence claim.
4. Keep a private import queue and administrative approval path for licensed manufacturer/dataset files. Upsert by source identity and canonical variant key, validate and deduplicate, track source refresh and conflicts. Never bulk publish unverified guesses or private user data.
5. Measure reference hits, misses, ambiguity, verification gaps, freshness, and actual avoided AI calls; use aggregated counters without exposing personal collection data.

## Scale and storage planning
At an illustrative 5 KB structured metadata and two optimized 300 KB images per variant:
| Variants | Metadata | Photos |
|---:|---:|---:|
| 100,000 | 0.5 GB | 60 GB |
| 1,000,000 | 5 GB | 600 GB |
| 10,000,000 | 50 GB | 6 TB |
These are decimal storage estimates, not configured storage quotas or prices. Add indexes, backups, object versions and thumbnails; actual size depends on datasets, image reuse and compression. User uploads remain separate. Confirm provider quotas, indexing and pagination before million-scale loads; use an indexed scalable reference store and object storage appropriate to load rather than unbounded entity scans.

## Phases
1. Schema, strict verification rules, exact-match lookup adapter, tests for ID ambiguity/edition separation and privacy. Reference-first integration into identification, preserving fallback behavior.
2. Administrator ingestion and review with source/licensing metadata, deduplication and safe incremental imports. Add existing authorized reference data only after verification. Do not claim data scale or savings before measuring.
3. Expand exact/typed matching to all five product types and existing enrich/autofill flows. For wine, distinguish vintage; for pipes distinguish shape-size variants; for spirits and cigars distinguish edition/format.
4. Licensed image asset pipeline, object-key deduplication, optimized derivatives, moderation and rights-removal workflow.
5. Load test indexed queries and bulk ingestion; measure avoided lookups, error rates, freshness, and cost. Scale underlying storage only as warranted.

## Weekly refresh (after trusted sources and ingestion are operational)
Use a scheduled, incremental synchronization job, not a weekly full scan. Track source cursor, ETag/revision and last successful checkpoint; process only new or changed product identities. Prioritize stale or conflicting records and recent verified lookup misses, within configured per-source limits and a hard AI-credit ceiling. Separate new commercial product facts from licensed visual assets. Review changed identity/edition, dimensions, and source disagreements before publishing; retain prior verified versions and mark unavailable sources without erasing valid historical evidence. Never turn a catalog refresh into a purchase or consumption alert. Log processed/unchanged/new/changed/ambiguous/rejected counts, errors, spend and last success, and alert administrators if failures or budgets block the run. Do not enable the schedule until source permissions, ingestion, validation and rollback are tested.

## Supabase foundation status, 2026-12-31
Owner selected reuse of the existing PipeKeeper Supabase project ref ofmgvlcvxusnatnszjll in us-west-2. The other two projects were not changed. Restored the paused project, inspected existing public/storage schemas (no public product tables or buckets), and applied the three migrations in catalog-migrations. A private object bucket exists with no client upload/read policies; image ingestion/publishing is not enabled. The exact GTIN RPC is the only catalog data API granted to client roles, with bounded results, verified status and module filtering; private intake/evidence tables are inaccessible. Anonymous direct table reads/writes are revoked. SQL tests with rolled-back fixtures verified ambiguity, kind isolation, draft exclusion, no direct read/write, and no private schema access. No synthetic rows retained.
The app UPC adapter now uses the Supabase publishable key only, never a service-role secret. It sends only normalized GTIN and module, not user/account/collection information. Reference hits show the existing candidate confirmation flow and avoid the LLM; pipe quick search is skipped for reference hits. Misses and errors fall back to the previous lookup. Wine vintage ambiguity and undocumented fields remain unresolved and visible; only selected candidates are passed to new-record confirmation. Live HTTP smoke from Base44 sandbox returned 200 with an empty result. Catalog is empty pending licensed source ingestion. Source approvals, object upload/read pipeline, exact typed lookup, pricing feeds and weekly refresh remain future work. Additional storage/traffic costs depend on actual demand; no new project was created.

### Verified-name pilot (2026-12-31)
- Bounded, category-specific, normalized exact / whole-word prefix identity lookup via `lookup_catalog_name(p_query, p_kind, p_limit)`. Exact identities rank first. No direct table grants; read-only API returns verified public product facts only.
- Six manually sourced pilot identities cover all five product types; 58 field-level evidence entries. Sources are manufacturer technical pages, not marketplace, availability, ratings or promotions. Data are reference specifications, not individual measurements or valuations. No images or identifiers inferred.
- SQL migration files 0004 and 0005 and rollback-only SQL regression in catalog-tests/verified_name_lookup.sql record the pilot. Sources remain permission-pending for automated collection, with refresh disabled. Do not enable bulk collection, automatic refresh or asset copying until source permissions and rights are documented.

### Administrator review queue and source-backed expansion (2026-12-31)
- Private candidate staging and explicit approve/reject SQL are available to the database administrator only; no direct anonymous/authenticated/service-role grants. This is not a general client write endpoint or an administrator UI.
- Candidates are deduplicated by source, product identity and payload/base-state fingerprint; strict field/type/range checks and source-origin constraints apply. Approval checks the original record snapshot and candidate fingerprint, rejects changed evidence, preserves superseded claims and merges only supplied factual fields. Automated intake refuses sources without explicit permission and enablement.
- Thirteen additional identities were staged, verified and approved individually using published maker technical facts; total 19 verified products, 156 verified claims, 17 sources. All automated-source permissions remain pending, all automated refresh switches off; no commercial image assets imported.
- SQL migrations 0007–0012 and regression files document the complete database change. Rollback-only fixtures tested authorization, staging/idempotency, field validation, explicit review, stale and tampered candidates, claim history and rejection. Source rights, scheduled synchronization, catalog admin UI, and licensing for images remain outstanding.

### Catalog-first owned-record review (2026-12-31)
- Both Enrich and Collection Tools now use the same verified-name lookup and owner-scoped full pagination across the five record types. Existing valuation tools are separate; enrichment never generates condition, inventory status, rating, valuation or photos.
- A scan is read-only and sends only product identity, not personal notes, account fields or inventory. Exact/variant-aware matches, unsupported facts and personal measurements are distinguished. Selected, approved factual corrections are reconstructed from fresh catalog results, owner and record snapshots before patching; post-save re-read verifies persistence. Source and old/new fields are recorded in CollectionActivity. No transaction spans the record and activity write; history failures are reported separately. The SDK does not expose compare-and-swap, so concurrent edits in the short final write window cannot be ruled out.
- Device-scoped week interval on collection home entry (with manual check and toggle). No continuous closed-app job, notification service or cross-device schedule; local storage persists only last completed date, toggle and pending count. Catalog outage is separate from a verified miss. No paid AI fallback is automatic in enrichment.
- The Brigham 2026 numbered edition was manually reviewed using the published technical listing and corroborated count at https://victorypipes.ca/shop/shop-tobacco-pipes/brigham-pipes/brigham-2026-tobacco-pipe-of-the-year/. The source shape descriptions conflict; no shape claim was entered. Six published dimensions remain model evidence, not individual measurements. Catalog now includes 20 verified identities. Source refresh remains disabled.

### Atomic refresh staging (2027-01-01)
- Applied migration 0015 to the existing PipeKeeper Supabase project. The private administrator-only staging transaction locks the source, compares the cursor, validates the upstream batch and source identities, requires confirmed permission, explicit adapter and rollback verification, and stages pending candidates and advances the checkpoint atomically. Success logs preserve processed/pending counts; backlog pages become due in one hour, completed sources in seven days.
- Rollback-only database tests passed: pending/revoked permissions, duplicate identities, rejection of unsupported fields, whole-batch rollback, no public product publication, cursor conflict, schedule and privilege isolation. 20 verified products remain, all 18 source permissions pending and all refresh switches disabled. No commercial images have been copied. External source adapters, rights confirmation, approved asset ingestion and scheduler activation remain blocked pending actual source permissions. No private collector data was written.

### Public reference expansion and preview assurance (2027-01-01)
- SQL audit scripts 0016–0019 record two reviewed expansion batches. 38 verified products: 6 pipes, 12 blends, 12 cigars, 4 spirits, 4 wines; 30 source permissions pending, zero sources with refresh enabled, and zero pending candidates.
- Public manufacturer technical facts only; no copied promotional descriptions, commercial artwork, price/stock signals, or collection record edits. Manufacturer model dimensions are reference specifications, not measurements of an owned pipe. Market, bore and vintage variants remain distinct.
- Preview test-data isolation, scarcity intake on manual and confirmation paths, and Reporting Center refetch-on-open repaired. Synthetic test-mode records 16/125 and 1/1 persisted and appeared in insurance-related reporting without fabricated figures. Pipe detail, report and Curator share the evidence-based replacement classification; unknown production evidence is not treated as easy replacement. Automated refresh still requires permissions and verified adapters.
- Browser QR acceptance exposed a misnamespaced custom owner field in PrivateLabel RLS. Repaired read/create/update/delete with platform creator ID, creator email, and data.owner_id all required; no admin bypass. Verified creation of two opaque QR labels on synthetic test-mode pipes and selection of both in the collection-wide sheet control. No actual hardware printing tested. Improved contrast of the collection-wide label panel on the dark page.
