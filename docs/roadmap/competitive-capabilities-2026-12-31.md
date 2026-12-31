# CollectionKeeper competitive capability review — 2026-12-31

## Product position
One collection-management platform: document, organize, understand and protect owned collections with reliable evidence, actionable approved edits, and seamless cross-module workflows. Do not compete on purchases, consumption prompts, advertising, marketplaces, or volume of a user's consumption.

## Code audit at 5e163b755fa6fc7ce7e4460b9ba3b337108ed29e
- Existing shared single-product photo and barcode identification: src/components/identify/* and src/components/addflow/AddFlowIdentify.jsx. UPC currently invokes a paid web/LLM lookup; not a shared commercial identity database. Improve quality rather than market barcode/photo as a missing feature. Bulk optical identification (multi-product recognition, not multiple views of one item) remains a separate workflow.
- Valuation is not just user-entered: PriceObservation, ValuationRecord, valuation sources, reports, appraisal/evidence, history and common valuation center already exist. Verified transaction feed and automatic exact-edition matching are the real gaps. Do not confuse asking and completed sale prices.
- InfinityBottle entity and pure summary/append-related utilities exist. No routed user-facing Infinity Bottle manager found in source. Finish a private vessel/history documentation UI with no recipe, mixing instructions or target quantities; no induced consumption.
- HumidorReading/maintenance/location entities and live page wiring exist for manual and recorded readings; source enum includes sensor/import, but hardware integration was not established. Begin with permissioned CSV/API import and user-defined threshold notifications; validate vendor access before committing to native Bluetooth.
- Shared StorageLocation, tobacco container management and wine inventory exist. Printable labels and an accessible visual position layout are good logical extensions.
- Community privacy, social feed, friends and private notes exist; do not claim a large crowd review database. Product-linked optionally public notes and moderation could follow reference catalog and participation.
- Beginner guides and recent collection balancing work already shipped. Do not add more scoring dimensions just to compete on a count: record useful factual fields, provenance and optional personal observations; keep default interface simple.
- Offline cross-device beginner progress exists; general account-scoped inventory offline reads and conflict-aware writes need dedicated design. Account-free disconnected mode is not a direct fit for the present cloud product.

## Roadmap and acceptance gates
1. Commercial reference infrastructure (all modules). Canonical product variants, barcode/typed lookup, source/licensing metadata, exact identity, no private inventory promotion, reviewed changes, indexed bounded queries, and measured avoided calls. Weekly incremental refresh only after approved sources/cache and budget limits. (See commercial-reference-catalog.md.)
2. Print & Locate (all modules). Private QR/item and location IDs, printable container labels with user-selected identity, contents, date, units and location; sheet and standard label layouts; scanned codes link to owned records after authentication. Build accessible 2D racks/shelves/bins and capacity, occupancy, and moves on existing location records. No public URL revealing private item identities. Tests for physical dimensions, print scaling, duplicate labels, empty/full slots, concurrent move conflict and authorization.
3. Faster Intake (all modules). Single identifier quality, then receipts, shelf/band/label photos; annotate each detected candidate and quantity, show conflicting editions, approve individually or in batch, skip ambiguous results, no silent inventory mutation. Evaluate recognition success, manual correction, duplicate prevention, latency and per-item credit cost. No external purchase functionality.
4. Collector Evidence (all modules). Improve valuation feed using permissioned sources and exact variants; source-date-currency-condition and estimate uncertainty, separate sale vs asking vs replacement. Build an opt-in, manually controlled appraisal refresh with clear usage caps; improve insurance export and records. Finish Infinity Bottle documentation UI from existing entity and utility. Add optional review detail with plain-language labels (documented evidence first).
5. Storage resilience (cigar + wine initially, reusable). Import humidity/temperature readings from supported, licensed APIs or CSV; user-defined threshold alerts with source/freshness and disconnected indicator; no hardcoded consumption prompts. User approval for device linking, revoke and audit credentials. Expand offline read-only, then encrypted, account-scoped pending writes with conflict review and sign-out purge.
6. Community reference contributions (all modules). Only after reference identity and moderation: opt-in sharing of product-linked observations distinguished from manufacturer data and private notes; anonymized aggregate cohorts only when genuinely adequate; no invented ratings, no copied competitor databases. 
7. Defer low-brand-fit features: menu/store discovery, purchase/drop alerts, embedded marketplace, native hardware manufacturing, or public reviews without community participation. Keep focus on collection management.

## Competitor evidence consulted
- ThePipeTool: https://www.thepipetool.com/view/index.php (detailed catalog fields and 20+ optional review dimensions)
- Cigar Scanner developer listing: https://play.google.com/store/apps/details?id=com.ionicframework.cigarscanner238202 (photo recognition and humidor conditions); vendor-specific hardware example: https://www.neptunecigar.com/hygrometers/cigar-scanner-wifi-hygrometer-and-thermometer
- OnlyDrams: https://www.onlydrams.app/ and https://www.onlydrams.app/help/articles/getting-started-with-onlydrams (bottle identity catalog, value, Infinity Bottles)
- Whiskybase: https://www.whiskybase.com/wp/resources/auction-value (completed-auction market methodology)
- CellarTracker: https://www.cellartracker.com/wine-cellar-app/ (label/receipt recognition, bin/barcode inventory and community notes)
- VinoCell: https://apps.vinocell.com/ (physical location representation)
- Vivino: https://www.vivino.com/en/wine-news/vivino-wine-scanner (label and menu recognition)
- Smokenotes jar-label claim was supplied in the comparison but not independently verified from a credible first-party listing. Printable private collection labels have standalone product value regardless.

