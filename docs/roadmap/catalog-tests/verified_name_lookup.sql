begin;
insert into public.catalog_products(kind,canonical_key,maker,name,status)
values ('pipe','test:ck:declared-draft:20261231','Catalog Test Fixture','CkRegression Draft','draft');
set local role anon;
do $$
begin
 if (select count(*) from public.lookup_catalog_name('  SAVINELLI   SIENA 320 KS  ','pipe',10))<>1 then raise exception 'case/space'; end if;
 if (select count(*) from public.lookup_catalog_name('CkRegression','pipe',10))<>0 then raise exception 'draft exposed'; end if;
 if (select count(*) from public.lookup_catalog_name('Oliva %','cigar',20))<>0 then raise exception 'wildcard'; end if;
 if (select count(*) from public.lookup_catalog_name('Haunted Bookshop','pipe',10))<>0 then raise exception 'wrong kind'; end if;
 if (select count(*) from public.lookup_catalog_name('Ol','cigar',20))<>0 then raise exception 'short input'; end if;
 if (select count(*) from public.lookup_catalog_name('Oliva Serie V Melanio','cigar',20))<2 then raise exception 'variant loss'; end if;
 if not exists (select 1 from public.lookup_catalog_name('Oliva Serie V Melanio','cigar',20) where name='Serie V Melanio Robusto') or not exists (select 1 from public.lookup_catalog_name('Oliva Serie V Melanio','cigar',20) where name='Serie V Melanio Maduro Robusto') then raise exception 'distinct wrapper identities lost'; end if;
 if (select count(*) from public.lookup_catalog_name('Oliva Serie V Melanio','cigar',1))<>1 then raise exception 'bounds'; end if;
 if (select count(*) from public.lookup_catalog_name('Haunted Bookshop',null,10))<>0 then raise exception 'kind required'; end if;
 if has_table_privilege('public.catalog_products','SELECT') or has_table_privilege('public.catalog_products','INSERT') then raise exception 'direct grant'; end if;
end $$;
reset role;
set local role authenticated;
do $$begin
if (select count(*) from public.lookup_catalog_name('Haunted Bookshop','blend',10))<>1 or has_table_privilege('public.catalog_products','UPDATE') then raise exception 'authenticated privilege'; end if;
end$$;
rollback;
select kind,count(*) as verified from public.catalog_products where status='verified' group by kind order by kind;
