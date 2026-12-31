begin;
create or replace function catalog_private.stage_reference_candidate(p_source_id uuid,p_mode text,p_kind text,p_key text,p_payload jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
  src catalog_private.sources%rowtype;
  snapshot jsonb;
  fp text;
  candidate_id uuid;
begin
  select * into strict src from catalog_private.sources where id=p_source_id;
  if p_mode is null or p_mode not in ('manual','authorized_refresh') or src.permission_status='revoked'
     or (p_mode='authorized_refresh' and (src.permission_status<>'approved' or not src.refresh_enabled)) then
    raise exception 'Source not approved for requested intake mode';
  end if;
  if p_kind is null or p_kind not in ('pipe','blend','bottle','cigar','wine') or coalesce(length(btrim(p_key)),0) not between 1 and 255
      or p_key ~ '[[:cntrl:]]' or jsonb_typeof(p_payload) is distinct from 'object'
      or not (p_payload ?& array['maker','name','variant_label','source_url','specifications'])
      or exists (select 1 from jsonb_object_keys(p_payload) k where k not in ('maker','name','variant_label','source_url','specifications'))
      or jsonb_typeof(p_payload->'maker') is distinct from 'string'
      or jsonb_typeof(p_payload->'name') is distinct from 'string'
      or jsonb_typeof(p_payload->'variant_label') is distinct from 'string'
      or jsonb_typeof(p_payload->'source_url') is distinct from 'string'
      or coalesce(length(btrim(p_payload->>'maker')),0) not between 1 and 255
      or coalesce(length(btrim(p_payload->>'name')),0) not between 1 and 255
      or length(p_payload->>'variant_label')>255
      or ((p_payload->>'maker')||(p_payload->>'name')||(p_payload->>'variant_label')) ~ '[[:cntrl:]]'
      or not catalog_private.reference_spec_valid(p_kind,p_payload->'specifications')
      or (p_payload->>'source_url') !~ '^https://[A-Za-z0-9.-]+(/[^[:space:]]*)?$'
      or lower(substring(p_payload->>'source_url' from '^https://([A-Za-z0-9.-]+)')) is distinct from lower(substring(src.endpoint from '^https://([A-Za-z0-9.-]+)'))
  then raise exception 'Invalid product identity, evidence URL, or specifications'; end if;
  select to_jsonb(p) into snapshot from public.catalog_products p where p.kind=p_kind and p.canonical_key=p_key;
  fp := md5(p_payload::text||'|'||coalesce(snapshot::text,'new')||'|'||p_mode);
  insert into catalog_private.reference_candidates(source_id,intake_mode,kind,canonical_key,payload,base_snapshot,fingerprint)
  values(p_source_id,p_mode,p_kind,p_key,p_payload,snapshot,fp)
  on conflict(source_id,kind,canonical_key,fingerprint) do nothing returning id into candidate_id;
  if candidate_id is null then
    select id into strict candidate_id from catalog_private.reference_candidates
    where source_id=p_source_id and kind=p_kind and canonical_key=p_key and fingerprint=fp;
  end if;
  return candidate_id;
end $$;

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
