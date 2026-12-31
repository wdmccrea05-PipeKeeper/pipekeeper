do $$declare role_name text; begin
 foreach role_name in array array['anon','authenticated','service_role'] loop
 if has_schema_privilege(role_name,'catalog_private','USAGE')
 or has_table_privilege(role_name,'catalog_private.reference_candidates','SELECT,INSERT,UPDATE,DELETE')
 or has_function_privilege(role_name,'catalog_private.stage_reference_candidate(uuid,text,text,text,jsonb)','EXECUTE')
 or has_function_privilege(role_name,'catalog_private.review_reference_candidate(uuid,text,text)','EXECUTE')
 then raise exception 'Unexpected private queue access for %',role_name; end if;
 end loop;
 if not has_function_privilege('anon','public.lookup_catalog_name(text,text,integer)','EXECUTE') then raise exception 'Public bounded lookup inaccessible'; end if;
end $$;
select 'private queue grants passed' as status;
