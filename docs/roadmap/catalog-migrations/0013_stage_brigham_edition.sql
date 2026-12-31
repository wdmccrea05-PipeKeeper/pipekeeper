begin;
insert into catalog_private.sources(name,endpoint,permission_status,permission_notes,refresh_enabled)
values ('Brigham 2026 Pipe of the Year — published technical listing','https://www.smokingpipes.com/pipes/new/Brigham/moreinfo.cfm?product_id=753737','pending','Manual review only; automated ingestion and artwork reuse not authorized. Edition count corroborated by Victory Pipes technical description.',false)
on conflict(name) do nothing;
select catalog_private.stage_reference_candidate(s.id,'manual','pipe','brigham:pipe-of-the-year:2026:canada-in-space',$reference${"maker":"Brigham","name":"Pipe of the Year 2026 — Canada in Space","variant_label":"2026 numbered edition, 125 pieces","source_url":"https://www.smokingpipes.com/pipes/new/Brigham/moreinfo.cfm?product_id=753737","specifications":{"line_or_series":"Pipe of the Year","release_year":2026,"production_count":125,"bowl_material":"Briar","stem_material":"Acrylic","finish":"Sandblast","country_of_origin":"Canada","length_mm":166.37,"weight_grams":56.7,"bowl_height_mm":55.63,"bowl_width_mm":38.1,"bowl_diameter_mm":20.07,"bowl_depth_mm":46.23}}$reference$::jsonb) as candidate_id
from catalog_private.sources s where s.name='Brigham 2026 Pipe of the Year — published technical listing';
commit;
