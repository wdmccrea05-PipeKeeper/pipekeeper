begin;
do $$
declare
 sid uuid; cid uuid; cid2 uuid; pid uuid; stale uuid; rejected uuid; payload jsonb;
begin
 insert into catalog_private.sources(name,endpoint,permission_status,refresh_enabled) values('CK test fixture source','https://example.invalid/fixtures','pending',false) returning id into sid;
 payload:=jsonb_build_object('maker','Fixture Maker','name','Fixture Item','variant_label','Exact edition','source_url','https://example.invalid/fixtures/item','specifications',jsonb_build_object('shape','Author','bowl_depth_mm',30));
 begin perform catalog_private.stage_reference_candidate(sid,'authorized_refresh','pipe','ck-test:fixture',payload); raise exception 'should block refresh'; exception when others then if sqlerrm not like 'Source not approved%' then raise; end if; end;
 begin perform catalog_private.stage_reference_candidate(sid,'manual','pipe','ck-test:fixture',jsonb_set(payload,'{specifications}', '{"purchase_price":99}'::jsonb)); raise exception 'should block personal data'; exception when others then if sqlerrm not like 'Invalid product%' then raise; end if; end;
 if catalog_private.reference_spec_valid('pipe','{"bowl_depth_mm":"30"}'::jsonb) then raise exception 'string dimension accepted'; end if;
 if catalog_private.reference_spec_valid('bottle','{"abv":101}'::jsonb) then raise exception 'invalid ABV accepted'; end if;
 if catalog_private.reference_spec_valid('blend','{"components":"Virginia"}'::jsonb) then raise exception 'invalid array accepted'; end if;
 if not catalog_private.reference_spec_valid('blend','{"components":["Virginia","Burley"],"cut":"Ribbon"}'::jsonb) then raise exception 'valid array rejected'; end if;
 begin perform catalog_private.stage_reference_candidate(sid,'manual','pipe','ck-test:fixture',jsonb_set(payload,'{source_url}','"https://unrelated.invalid/item"'::jsonb)); raise exception 'wrong-origin accepted'; exception when others then if sqlerrm not like 'Invalid product%' then raise; end if; end;
 cid:=catalog_private.stage_reference_candidate(sid,'manual','pipe','ck-test:fixture',payload);
 cid2:=catalog_private.stage_reference_candidate(sid,'manual','pipe','ck-test:fixture',payload);
 if cid<>cid2 then raise exception 'not idempotent'; end if;
 if exists(select 1 from public.catalog_products where canonical_key='ck-test:fixture') then raise exception 'staging changed public data'; end if;
 pid:=catalog_private.review_reference_candidate(cid,'approve','Reviewed fixture.');
 if not exists(select 1 from public.catalog_products where id=pid and status='verified' and specifications->>'bowl_depth_mm'='30') then raise exception 'approval not applied'; end if;
 if (select count(*) from catalog_private.claims where product_id=pid and review_status='verified')<>5 then raise exception 'claims missing'; end if;
 stale:=catalog_private.stage_reference_candidate(sid,'manual','pipe','ck-test:fixture',jsonb_set(payload,'{specifications,bowl_depth_mm}','31'::jsonb));
 cid:=catalog_private.stage_reference_candidate(sid,'manual','pipe','ck-test:fixture',jsonb_set(payload,'{specifications,bowl_depth_mm}','32'::jsonb));
 perform catalog_private.review_reference_candidate(cid,'approve','Reviewed revised reference.');
 begin perform catalog_private.review_reference_candidate(stale,'approve','Stale review.'); raise exception 'stale approved'; exception when others then if sqlerrm not like 'Product changed%' then raise; end if; end;
 if (select count(*) from catalog_private.claims where product_id=pid and field_path='bowl_depth_mm' and review_status='superseded')<>1 then raise exception 'old evidence not preserved'; end if;
 stale:=catalog_private.stage_reference_candidate(sid,'manual','pipe','ck-test:changed',payload);
 update catalog_private.reference_candidates as rc set payload=jsonb_set(rc.payload,'{specifications,bowl_depth_mm}','33'::jsonb) where id=stale;
 begin perform catalog_private.review_reference_candidate(stale,'approve','Tampered fixture.'); raise exception 'changed candidate approved'; exception when others then if sqlerrm not like 'Candidate evidence changed%' then raise; end if; end;
 rejected:=catalog_private.stage_reference_candidate(sid,'manual','pipe','ck-test:other',payload);
 perform catalog_private.review_reference_candidate(rejected,'reject','Rejected fixture.');
 if exists(select 1 from public.catalog_products where canonical_key='ck-test:other') then raise exception 'rejection published'; end if;
end $$;
rollback;
select 'rolled-back private queue checks passed' as status,(select count(*) from public.catalog_products) products,(select count(*) from catalog_private.reference_candidates) candidates;
