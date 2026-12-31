begin;
do $review$
declare cid uuid;
begin
if not exists(select 1 from public.catalog_products where kind='pipe' and canonical_key='brigham:pipe-of-the-year:2026:canada-in-space') then
select c.id into strict cid from catalog_private.reference_candidates c join catalog_private.sources s on s.id=c.source_id
where s.name='Brigham 2026 Pipe of the Year — published technical listing' and c.kind='pipe' and c.canonical_key='brigham:pipe-of-the-year:2026:canada-in-space' and c.intake_mode='manual' and c.payload=$reference${"maker":"Brigham","name":"Pipe of the Year 2026 — Canada in Space","variant_label":"2026 numbered edition, 125 pieces","source_url":"https://www.smokingpipes.com/pipes/new/Brigham/moreinfo.cfm?product_id=753737","specifications":{"line_or_series":"Pipe of the Year","release_year":2026,"production_count":125,"bowl_material":"Briar","stem_material":"Acrylic","finish":"Sandblast","country_of_origin":"Canada","length_mm":166.37,"weight_grams":56.7,"bowl_height_mm":55.63,"bowl_width_mm":38.1,"bowl_diameter_mm":20.07,"bowl_depth_mm":46.23}}$reference$::jsonb and c.review_status='pending' and c.base_snapshot is null;
perform catalog_private.review_reference_candidate(cid,'approve','Verified published measurements are model reference only; 125 numbered pieces independently corroborated. Conflicting shape terms intentionally excluded. No prices, images or availability data.');
end if;
end $review$;
commit;
