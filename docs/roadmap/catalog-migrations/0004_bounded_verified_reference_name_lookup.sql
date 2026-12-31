-- Bounded, verified-only typed identity lookup. No personal data or direct table grants.
begin;
alter table public.catalog_products
  add column search_name text generated always as (lower(btrim(regexp_replace(name,'[[:space:]]+',' ','g')))) stored,
  add column search_maker_name text generated always as (lower(btrim(regexp_replace(maker||' '||name,'[[:space:]]+',' ','g')))) stored;
create index catalog_products_verified_name_prefix_idx on public.catalog_products
  (kind,search_name text_pattern_ops) where status='verified';
create index catalog_products_verified_combined_prefix_idx on public.catalog_products
  (kind,search_maker_name text_pattern_ops) where status='verified';
create function public.lookup_catalog_name(p_query text,p_kind text,p_limit integer default 10)
returns table(id uuid,kind text,maker text,name text,variant_label text,specifications jsonb,source_url text,source_name text,verified_at timestamptz)
language sql stable security definer set search_path='' as $$
  with input as (
    select lower(btrim(regexp_replace(p_query,'[[:space:]]+',' ','g'))) as q
    where char_length(p_query) between 3 and 160
      and p_query !~ '[[:cntrl:]]'
      and p_kind in ('pipe','blend','bottle','cigar','wine')
  ), term as (
    select q,replace(replace(replace(q,'!','!!'),'%','!%'),'_','!_') as pat
    from input where char_length(q) between 3 and 160 and q ~ '[[:alnum:]]'
  )
  select p.id,p.kind,p.maker,p.name,p.variant_label,p.specifications,p.source_url,p.source_name,p.verified_at
  from term t join public.catalog_products p on p.kind=p_kind and p.status='verified'
  where p.search_name=t.q or p.search_maker_name=t.q
     or p.search_name like t.pat||' %' escape '!'
     or p.search_maker_name like t.pat||' %' escape '!'
  order by case when p.search_maker_name=t.q or p.search_name=t.q then 0 else 1 end,
    p.search_maker_name,p.variant_label,p.id
  limit greatest(1,least(20,coalesce(p_limit,10)))
$$;
revoke all on function public.lookup_catalog_name(text,text,integer) from public,anon,authenticated;
grant execute on function public.lookup_catalog_name(text,text,integer) to anon,authenticated;
commit;
