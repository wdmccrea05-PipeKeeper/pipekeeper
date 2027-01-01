-- Transaction-only verification; no fixture source, candidate, run or product remains.
begin;
do $$
declare s uuid; r jsonb; payload jsonb; batch jsonb; role_name text;
begin
 foreach role_name in array array['anon','authenticated','service_role'] loop
   if has_function_privilege(role_name,'catalog_private.stage_reference_refresh_batch(uuid,text,text,jsonb,boolean)','EXECUTE') then raise exception 'Unexpected refresh permission'; end if;
 end loop;
 insert into catalog_private.sources(name,endpoint,permission_status,refresh_enabled,permission_notes)
 values ('CK atomic refresh fixture','https://example.invalid/technical','pending',false,'Fixture only; rolled back') returning id into s;
 payload:=jsonb_build_object('maker','Fixture Maker','name','Fixture Item','variant_label','Edition','source_url','https://example.invalid/item','specifications',jsonb_build_object('shape','Author'));
 batch:=jsonb_build_array(jsonb_build_object('sourceId','item1','kind','pipe','canonicalKey','ck-test:atomic-refresh','payload',payload));
 begin perform catalog_private.stage_reference_refresh_batch(s,null,'1',batch,false); raise exception 'unexpected success'; exception when others then if sqlerrm not like 'Refresh source not ready%' then raise; end if; end;
 update catalog_private.sources set permission_status='approved',refresh_enabled=true,adapter_verified=true,rollback_verified=true,refresh_max_records=2 where id=s;
 begin perform catalog_private.stage_reference_refresh_batch(s,null,'1',batch||batch,false); raise exception 'unexpected success'; exception when others then if sqlerrm not like 'Duplicate refresh identity%' then raise; end if; end;
 begin perform catalog_private.stage_reference_refresh_batch(s,null,'1',batch||jsonb_build_array(jsonb_build_object('sourceId','item2','kind','pipe','canonicalKey','ck-test:atomic-invalid','payload',jsonb_set(payload,'{specifications}','{"purchase_price":50}'::jsonb))),false); raise exception 'unexpected success'; exception when others then if sqlerrm not like 'Invalid product%' then raise; end if; end;
 if exists(select 1 from catalog_private.reference_candidates where source_id=s) or exists(select 1 from catalog_private.refresh_runs where source_id=s) or (select refresh_cursor from catalog_private.sources where id=s) is not null then raise exception 'Partial batch committed'; end if;
 r:=catalog_private.stage_reference_refresh_batch(s,null,'1',batch,false);
 if not (r->>'committed')::boolean or r->>'cursor'<>'1' or (r->>'count')::integer<>1 then raise exception 'Commit receipt incorrect'; end if;
 if (select refresh_cursor from catalog_private.sources where id=s)<>'1' or (select count(*) from catalog_private.reference_candidates where source_id=s and review_status='pending')<>1 or (select count(*) from catalog_private.refresh_runs where source_id=s and state='success')<>1 then raise exception 'Atomic stage missing'; end if;
 if exists(select 1 from public.catalog_products where canonical_key='ck-test:atomic-refresh') then raise exception 'Refresh published unreviewed data'; end if;
 begin perform catalog_private.stage_reference_refresh_batch(s,null,'2',batch,false); raise exception 'unexpected success'; exception when others then if sqlerrm not like 'Refresh cursor changed%' then raise; end if; end;
 begin perform catalog_private.stage_reference_refresh_batch(s,'1','2',batch,false); raise exception 'unexpected success'; exception when others then if sqlerrm not like 'Refresh not due%' then raise; end if; end;
 update catalog_private.sources set next_attempt_at=null,permission_status='revoked',refresh_enabled=false where id=s;
 begin perform catalog_private.stage_reference_refresh_batch(s,'1','2',batch,false); raise exception 'unexpected success'; exception when others then if sqlerrm not like 'Refresh source not ready%' then raise; end if; end;
end $$;
rollback;
select 'Atomic staging, rollback, cursor, due date, permission and private grants passed' as status,
 (select count(*) from public.catalog_products) as products,
 (select count(*) from catalog_private.sources where refresh_enabled) as enabled_sources;
