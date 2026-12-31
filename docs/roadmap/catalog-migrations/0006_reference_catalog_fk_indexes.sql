begin;
-- Support future source refresh, provenance audits and asset relation checks.
create index if not exists catalog_claims_source_id_idx on catalog_private.claims(source_id);
create index if not exists catalog_refresh_runs_source_id_idx on catalog_private.refresh_runs(source_id);
create index if not exists catalog_product_assets_asset_id_idx on public.catalog_product_assets(asset_id);
commit;
