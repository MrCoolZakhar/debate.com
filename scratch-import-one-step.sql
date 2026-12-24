-- DRAFT FOR CHRISTIAN, NOT APPLIED (Peter said yes to "Import as one step on the server", 23 Dec 2026).
-- The same writes manage/[slug]/import/page.tsx makes today, in the same order, in one transaction: delegations, people,
-- pools, fills on people already there, payments (mark_invoices_paid), allocations. Security INVOKER: every existing
-- policy and trigger still applies. A country taken in the meantime is the one thing that does not undo the import.
-- Tested undone on the demo conference (23 Dec 2026) with unpaid people only: allocation, a country already taken (noted, import goes
-- on), a school typed two ways (one school), and a failure halfway (nobody added). NOT tested: people marked paid, pools, updates.
-- p_rows: [{k, mode:'create'|'update', id, email, name, role, society, paid, pool:'spots_purchased'|'advisor_spots_purchased'|null,
--           committee, country_code, country_name, seat}]
create or replace function public.import_people(p_conf uuid, p_accept boolean, p_rows jsonb)
returns jsonb language plpgsql security invoker set search_path to 'public','pg_temp' set statement_timeout to '60s' as $f$
declare
  r jsonb; v_soc uuid; v_app uuid; v_ids uuid[]; v_paid uuid[] := '{}'; v_res jsonb; v_out jsonb := '[]'::jsonb; v_note text; v_seated boolean;
  v_pay text;
begin
  if not public.is_conference_organizer(p_conf) then raise exception 'You cannot import people into this conference.' using errcode = '42501'; end if;
  if jsonb_array_length(p_rows) > 2000 then raise exception 'Import up to 2,000 people at a time.'; end if;

  insert into societies (conference_id, name, name_normalized)
  select distinct on (lower(btrim(x->>'society'))) p_conf, btrim(x->>'society'), lower(btrim(x->>'society'))
    from jsonb_array_elements(p_rows) x
   where btrim(coalesce(x->>'society','')) <> ''
     and not exists (select 1 from societies s where s.conference_id = p_conf and s.name_normalized = lower(btrim(x->>'society')));

  create temp table _imp (k int primary key, app uuid, soc uuid, row jsonb) on commit drop;
  insert into _imp select (x->>'k')::int, case when x->>'mode' = 'update' then (x->>'id')::uuid else gen_random_uuid() end,
         (select s.id from societies s where s.conference_id = p_conf and s.name_normalized = lower(btrim(x->>'society'))), x
    from jsonb_array_elements(p_rows) x;

  insert into applications (id, conference_id, invited_email, invited_name, role, society_id, is_independent, is_head_delegate,
                            status, decided_by, decided_at, payment_status, self_paid, submitted_at)
  select i.app, p_conf, i.row->>'email', i.row->>'name', i.row->>'role', i.soc, i.soc is null, i.row->>'role' = 'head-delegate',
         case when p_accept then 'accepted' else 'submitted' end, case when p_accept then auth.uid() end, case when p_accept then now() end,
         case when (i.row->>'paid')::boolean then 'paid' else 'unpaid' end, (i.row->>'paid')::boolean, now()
    from _imp i where i.row->>'mode' = 'create' order by i.k;

  update societies s set spots_purchased = coalesce(s.spots_purchased,0) + x.d, advisor_spots_purchased = coalesce(s.advisor_spots_purchased,0) + x.a
    from (select i.soc, count(*) filter (where i.row->>'pool' = 'spots_purchased')::int d, count(*) filter (where i.row->>'pool' = 'advisor_spots_purchased')::int a
            from _imp i where i.row->>'mode' = 'create' and (i.row->>'paid')::boolean and i.soc is not null group by 1) x
   where s.id = x.soc and x.d + x.a > 0;

  -- Fill blanks only: a missing cell never clears anything. Payment is never touched on a person already there.
  update applications a set invited_name = coalesce(nullif(btrim(i.row->>'name'),''), a.invited_name),
         society_id = coalesce(i.soc, a.society_id), is_independent = case when i.soc is not null then false else a.is_independent end
    from _imp i where i.row->>'mode' = 'update' and a.id = i.app and a.conference_id = p_conf
     and (nullif(btrim(i.row->>'name'),'') is not null or i.soc is not null);

  select array_agg(v.id) into v_ids from invoices v join _imp i on i.app = v.application_id
   where i.row->>'mode' = 'create' and (i.row->>'paid')::boolean and v.kind in ('role_fee','app_fee') and v.status = 'open';
  if v_ids is not null then
    v_res := public.mark_invoices_paid(p_invoice_ids := v_ids, p_method := 'other', p_note := 'Paid before the import');
    if not coalesce((v_res->>'ok')::boolean, false) then raise exception '%', coalesce(v_res->>'error', 'The payments could not be recorded, so nothing was imported.'); end if;
  end if;

  for r, v_app in select i.row, i.app from _imp i order by i.k loop
    v_note := null; v_seated := false;
    if r->>'committee' is not null and r->>'country_code' is not null and (p_accept or r->>'mode' = 'update') then
      begin
        insert into conference_allocations (conference_id, conference_committee_id, user_id, country_code, country_name, application_id, seat, assigned_by)
        values (p_conf, (r->>'committee')::uuid, null, r->>'country_code', r->>'country_name', v_app, coalesce((r->>'seat')::int, 1), auth.uid());
        update applications set status = 'assigned', assigned_committee_id = (r->>'committee')::uuid, assigned_country_code = r->>'country_code',
               assigned_country_name = r->>'country_name', decided_by = auth.uid(), decided_at = now() where id = v_app;
        v_seated := true;
      exception when unique_violation then v_note := 'Country was allocated to someone else in the meantime.';
      end;
    end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object('k', (r->>'k')::int, 'id', v_app, 'allocated', v_seated, 'note', v_note));
  end loop;
  drop table _imp;
  return jsonb_build_object('ok', true, 'rows', v_out);
end $f$;
-- revoke all on function public.import_people(uuid, boolean, jsonb) from public, anon;
-- grant execute on function public.import_people(uuid, boolean, jsonb) to authenticated;
