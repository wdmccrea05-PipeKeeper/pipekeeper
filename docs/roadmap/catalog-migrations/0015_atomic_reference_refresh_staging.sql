-- Weekly candidate refresh: atomic staging and cursor advancement, no publishing.
begin;
alter table catalog_private.sources
  add column adapter_verified boolean not null default false,
  add column rollback_verified boolean not null default false,
  add column refresh_max_records integer not null default 100 check (refresh_max_records between 1 and 500),
  add column next_attempt_at timestamptz;
create function catalog_private.stage_reference_refresh_batch(
  p_source_id uuid,p_expected_cursor text,p_next_cursor text,p_records jsonb,p_more_available boolean default false
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 src catalog_private.sources%rowtype;
 item jsonb; n integer; candidate_id uuid; touched uuid[]:=array[]::uuid[];
 started timestamptz:=clock_timestamp(); run_id uuid;
begin
 select * into strict src from catalog_private.sources where id=p_source_id for update;
 if src.permission_status<>'approved' or not src.refresh_enabled or not src.adapter_verified or not src.rollback_verified or coalesce(length(btrim(src.permission_notes)),0)=0 then
  raise exception 'Refresh source not ready';
 end if;
 if src.refresh_cursor is distinct from p_expected_cursor then raise exception 'Refresh cursor changed'; end if;
 if src.next_attempt_at is not null and src.next_attempt_at>started then raise exception 'Refresh not due'; end if;
 if p_more_available is null or coalesce(length(p_next_cursor),0) not between 1 and 2048 or
    (p_expected_cursor is not null and length(p_expected_cursor)>2048) or
    jsonb_typeof(p_records) is distinct from 'array' or length(p_records::text)>1000000 then
  raise exception 'Invalid refresh batch';
 end if;
 n:=jsonb_array_length(p_records);
 if n>src.refresh_max_records or ((n>0 or p_more_available) and p_next_cursor is not distinct from p_expected_cursor) then
  raise exception 'Refresh budget or cursor violation';
 end if;
 if exists(select 1 from jsonb_array_elements(p_records) e where jsonb_typeof(e) is distinct from 'object') then raise exception 'Invalid refresh item'; end if;
 if exists(select 1 from jsonb_array_elements(p_records) e where not (e ?& array['sourceId','kind','canonicalKey','payload'])
    or exists(select 1 from jsonb_object_keys(e) k where k not in ('sourceId','kind','canonicalKey','payload'))
    or jsonb_typeof(e->'sourceId') is distinct from 'string'
    or coalesce(length(btrim(e->>'sourceId')),0) not between 1 and 256
    or (e->>'sourceId') ~ '[[:cntrl:]]'
    or jsonb_typeof(e->'kind') is distinct from 'string'
    or jsonb_typeof(e->'canonicalKey') is distinct from 'string') then raise exception 'Invalid refresh item'; end if;
 if (select count(distinct e->>'sourceId') from jsonb_array_elements(p_records) e)<>n or
    (select count(distinct (e->>'kind',e->>'canonicalKey')) from jsonb_array_elements(p_records) e)<>n then
   raise exception 'Duplicate refresh identity';
 end if;
 for item in select value from jsonb_array_elements(p_records) loop
   candidate_id:=catalog_private.stage_reference_candidate(p_source_id,'authorized_refresh',item->>'kind',item->>'canonicalKey',item->'payload');
   touched:=array_append(touched,candidate_id);
 end loop;
 -- Cursor and candidate queue commit together. No verified facts or assets are changed.
 update catalog_private.sources set refresh_cursor=p_next_cursor,last_success_at=clock_timestamp(),
    next_attempt_at=clock_timestamp()+case when p_more_available then interval '1 hour' else interval '7 days' end where id=p_source_id;
 insert into catalog_private.refresh_runs(source_id,started_at,finished_at,state,counts)
 values(p_source_id,started,clock_timestamp(),'success',jsonb_build_object('processed',n,'pending_review',(select count(*) from catalog_private.reference_candidates c where c.id=any(touched) and c.review_status='pending'),'more_available',p_more_available))
 returning id into run_id;
 return jsonb_build_object('committed',true,'cursor',p_next_cursor,'count',n,'runId',run_id);
end $$;
revoke all on function catalog_private.stage_reference_refresh_batch(uuid,text,text,jsonb,boolean) from public,anon,authenticated,service_role;
commit;
