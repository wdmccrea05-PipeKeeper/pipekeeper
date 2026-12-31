begin;
create or replace function catalog_private.reference_spec_valid(p_kind text,p_specs jsonb)
returns boolean language sql immutable security invoker set search_path='' as $$
 select coalesce(jsonb_typeof(p_specs)='object' and length(p_specs::text)<=12000
   and not exists (
       select 1 from jsonb_each(case when jsonb_typeof(p_specs)='object' then p_specs else '{}'::jsonb end) v
       where not (v.key=any(case p_kind
       when 'pipe' then array['line_or_series','model_or_series','shape_number','shape','bowl_style','shank_shape','bend','size_class','bowl_material','stem_material','finish','country_of_origin','length_mm','weight_grams','bowl_height_mm','bowl_width_mm','bowl_diameter_mm','bowl_depth_mm','production_count','release_year']
       when 'blend' then array['blend_type','strength','cut','packaging_size','region','country','production_status','components']
       when 'bottle' then array['type','age','abv','proof','region','country','bottle_size','edition','batch','production_count']
       when 'cigar' then array['line','vitola','wrapper','binder','filler','country_of_origin','factory','body','strength','production_status','release_type','length_inches','ring_gauge','production_count']
       when 'wine' then array['vintage','varietal','region','appellation','style','abv','blend_components','bottle_size']
       else array[]::text[] end))
       or case
          when v.key in ('components','blend_components') then
            case when jsonb_typeof(v.value)='array' then jsonb_array_length(v.value) not between 1 and 20
              or exists(select 1 from jsonb_array_elements(v.value) a where jsonb_typeof(a)<>'string' or length(btrim(a#>>'{}')) not between 1 and 100 or (a#>>'{}') ~ '[[:cntrl:]]')
            else true end
          when v.key in ('length_mm','weight_grams','bowl_height_mm','bowl_width_mm','bowl_diameter_mm','bowl_depth_mm','production_count','release_year','age','abv','proof','length_inches','ring_gauge','vintage') then
            case when jsonb_typeof(v.value)='number' then
              case v.key
              when 'abv' then (v.value#>>'{}')::numeric not between 0 and 100
              when 'proof' then (v.value#>>'{}')::numeric not between 0 and 200
              when 'age' then (v.value#>>'{}')::numeric not between 0 and 200
              when 'vintage' then (v.value#>>'{}')::numeric not between 1800 and 2100 or mod((v.value#>>'{}')::numeric,1)<>0
              when 'release_year' then (v.value#>>'{}')::numeric not between 1800 and 2100 or mod((v.value#>>'{}')::numeric,1)<>0
              when 'production_count' then (v.value#>>'{}')::numeric not between 1 and 10000000 or mod((v.value#>>'{}')::numeric,1)<>0
              when 'ring_gauge' then (v.value#>>'{}')::numeric not between 1 and 200 or mod((v.value#>>'{}')::numeric,1)<>0
              when 'length_inches' then (v.value#>>'{}')::numeric not between 0.1 and 30
              when 'length_mm' then (v.value#>>'{}')::numeric not between 1 and 1500
              when 'weight_grams' then (v.value#>>'{}')::numeric not between 1 and 10000
              else (v.value#>>'{}')::numeric not between 1 and 500 end
            else true end
          else jsonb_typeof(v.value)<>'string' or length(btrim(v.value#>>'{}')) not between 1 and 500 or (v.value#>>'{}') ~ '[[:cntrl:]]'
          end
   ),false)
$$;
commit;
