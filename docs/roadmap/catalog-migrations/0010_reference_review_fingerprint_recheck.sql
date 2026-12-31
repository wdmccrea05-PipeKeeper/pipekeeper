begin;
create or replace function catalog_private.review_reference_candidate(p_candidate_id uuid,p_decision text,p_note text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
  c catalog_private.reference_candidates%rowtype;
  src catalog_private.sources%rowtype;
  current_product public.catalog_products%rowtype;
  prod_id uuid;
  info jsonb;
  claim record;
begin
  if p_decision is null or p_decision not in ('approve','reject') or coalesce(length(btrim(p_note)),0) not between 1 and 1000 then raise exception 'Explicit review decision and note required'; end if;
  select * into strict c from catalog_private.reference_candidates where id=p_candidate_id for update;
  if c.review_status<>'pending' then raise exception 'Candidate already reviewed'; end if;
  if c.fingerprint is distinct from md5(c.payload::text||'|'||coalesce(c.base_snapshot::text,'new')||'|'||c.intake_mode)
     or not catalog_private.reference_spec_valid(c.kind,c.payload->'specifications') then
    raise exception 'Candidate evidence changed or is invalid; stage again';
  end if;
  if p_decision='reject' then
    update catalog_private.reference_candidates set review_status='rejected',review_note=p_note,reviewed_at=clock_timestamp() where id=c.id;
    return null;
  end if;
  select * into strict src from catalog_private.sources where id=c.source_id for share;
  if src.permission_status='revoked' or (c.intake_mode='authorized_refresh' and (src.permission_status<>'approved' or not src.refresh_enabled))
    or lower(substring(c.payload->>'source_url' from '^https://([A-Za-z0-9.-]+)')) is distinct from lower(substring(src.endpoint from '^https://([A-Za-z0-9.-]+)'))
    then raise exception 'Source permission or origin changed'; end if;
  select * into current_product from public.catalog_products p where p.kind=c.kind and p.canonical_key=c.canonical_key for update;
  if found then
    if to_jsonb(current_product) is distinct from c.base_snapshot then raise exception 'Product changed after candidate staging; refresh review'; end if;
    if current_product.status='retired' or current_product.maker is distinct from c.payload->>'maker'
       or current_product.name is distinct from c.payload->>'name' or current_product.variant_label is distinct from c.payload->>'variant_label'
       or current_product.source_name is distinct from src.name then
       raise exception 'Identity, source, or status conflict; manual reconciliation required';
    end if;
    prod_id:=current_product.id;
    update public.catalog_products set specifications=current_product.specifications||(c.payload->'specifications'),
      status='verified',source_url=c.payload->>'source_url',source_name=src.name,verified_at=clock_timestamp(),updated_at=clock_timestamp()
      where id=prod_id;
  else
    if c.base_snapshot is not null then raise exception 'Original product missing; refresh review'; end if;
    insert into public.catalog_products(kind,canonical_key,maker,name,variant_label,specifications,status,source_url,source_name,verified_at,updated_at)
      values(c.kind,c.canonical_key,c.payload->>'maker',c.payload->>'name',c.payload->>'variant_label',c.payload->'specifications','verified',c.payload->>'source_url',src.name,clock_timestamp(),clock_timestamp())
      returning id into prod_id;
  end if;
  info:=c.payload->'specifications'||jsonb_build_object('maker',c.payload->'maker','name',c.payload->'name','variant_label',c.payload->'variant_label');
  for claim in select key,value from jsonb_each(info) loop
    update catalog_private.claims set review_status='superseded'
     where product_id=prod_id and source_id=c.source_id and field_path=claim.key and review_status='verified' and value is distinct from claim.value;
    if not exists(select 1 from catalog_private.claims where product_id=prod_id and source_id=c.source_id and field_path=claim.key and value=claim.value and review_status='verified' and source_url=c.payload->>'source_url') then
      insert into catalog_private.claims(product_id,source_id,field_path,value,source_url,review_status)
      values(prod_id,c.source_id,claim.key,claim.value,c.payload->>'source_url','verified');
    end if;
  end loop;
  update catalog_private.reference_candidates set review_status='approved',review_note=p_note,reviewed_at=clock_timestamp() where id=c.id;
  return prod_id;
end $$;
commit;
