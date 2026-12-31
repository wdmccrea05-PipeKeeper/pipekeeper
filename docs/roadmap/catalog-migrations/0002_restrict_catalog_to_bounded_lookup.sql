begin;
-- Limit the public API to a bounded exact-identifier lookup, not direct catalog browsing.
revoke all on public.catalog_products,public.catalog_identifiers,public.catalog_assets,public.catalog_product_assets from public,anon,authenticated;
alter function public.lookup_catalog_gtin(text,text) security definer;
alter function public.lookup_catalog_gtin(text,text) set search_path = '';
revoke all on function public.lookup_catalog_gtin(text,text) from public,anon,authenticated;
grant execute on function public.lookup_catalog_gtin(text,text) to anon,authenticated;
commit;
