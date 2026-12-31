-- scratch-email-fixes-dec28.sql (Peter, 28 Dec 2026: "Fix the mistakes, the long stuff, the waiting on you
-- emails, the missing pictures, and the code showing." and "never mention how many minutes to get to a check mark")
-- 1. Bold works when a name has a stray space ("**Name **" printed its stars).
-- 2. A long gavelling.com address is never printed: "Label: https://..." becomes the label as a link, any other becomes a link.
-- 3. The gavel committee emblem has no PNG on the site: use the Gavelling tile, which is live.
-- 4. <strong> typed into a note printed as code: ** instead. The chairs email is signed by us, not by their own team.
-- 5. Unfinished application: two short links in place of two long addresses.
-- 6. Checkmark and sponsor emails count steps, never minutes.
create or replace function public.gavelling_email_inline_v2(p_text text)
returns text language plpgsql immutable as $function$
declare v text; a constant text := '" target="_blank" class="e-link" style="color:#1B3828;font-weight:bold;text-decoration:underline;">';
begin
  v := replace(replace(replace(replace(coalesce(p_text,''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;');
  v := regexp_replace(v, '\*\*[ ]*([^*]*[^* ])[ ]*\*\*', '<strong>\1</strong>', 'g');
  v := regexp_replace(v, '\[([^\]\[]+)\]\((https://[^\s()<>]+)\)', '<a href="\2' || a || '\1</a>', 'g');
  -- A whole line "Do this: https://gavelling.com/long/address"
  v := regexp_replace(v, '(^|\n)([^\n:<>]{3,70}): (https://gavelling\.com/[^\s<>()]{12,}[^\s<>().,;:!?])(?=\s*($|\n))', '\1<a href="\3' || a || '\2</a>', 'g');
  -- Any other long one, inside a sentence
  v := regexp_replace(v, '(?<!["''=(/])https://(gavelling\.com)/[^\s<>()]{22,}[^\s<>().,;:!?]', '<a href="\&' || a || '\1</a>', 'g');
  return v;
end $function$;

create or replace function public.gavelling_email_logo_url_v2(p_url text)
returns text language sql immutable as $function$
  select case
    when nullif(btrim(coalesce(p_url,'')),'') is null then null
    when btrim(p_url) = '/committee-emblems/gavel.svg' then public.gavelling_email_asset_base_v2() || 'tile-gavelling.png'
    when btrim(p_url) ~ '^/(logos|committee-emblems)/[A-Za-z0-9_-]+\.svg$'
      then public.gavelling_email_asset_base_v2() || 'emblems/' || regexp_replace(substr(btrim(p_url), 2), '\.svg$', '.png')
    when btrim(p_url) ~ '^/[A-Za-z0-9]' and btrim(p_url) !~* '\.svg(\?|$)' then 'https://gavelling.com' || btrim(p_url)
    when btrim(p_url) ~* '^https://[A-Za-z0-9.-]+/' and btrim(p_url) !~* '\.svg(\?|$)' and btrim(p_url) !~ '["<>\s]' then btrim(p_url)
    else null end
$function$;

do $x$
declare e record; d text; i int;
begin
  for e in select * from (values
    ('queue_chair_setup_reminders', array[
      ['<strong>Not sure where to start?</strong> Reply to this email - it reaches the Gavelling team directly, and we answer these ourselves.'');',
       '**Not sure where to start?** Reply to this email. It reaches the Gavelling team directly.'', null,
      jsonb_build_object(''signoff'', jsonb_build_object(''line'', ''Need a hand finding chairs? Reply and I will help.'', ''who'', ''Peter, founder of Gavelling'')));']]),
    ('transfer_listing_to_organiser', array[
      ['<strong>Questions?</strong>', '**Questions?**']]),
    ('founder_welcome_render', array[
      ['Get verified in minutes', 'Get your blue checkmark']]),
    ('render_draft_reminder_v2', array[
      ['Not applying after all? You can delete the draft at {{draft_link}}. To stop reminders about it, use {{draft_stop_link}}.',
       'Not applying after all? [Delete my draft]({{draft_link}}) or [stop these reminders]({{draft_stop_link}}).'],
      ['  if coalesce(btrim(v_subject), '''') = '''' or', '  -- The plain-text copy shows the address itself.
  v_body := regexp_replace(v_body, ''\[([^\]\[]+)\]\((https://[^\s()<>]+)\)'', ''\1: \2'', ''g'');

  if coalesce(btrim(v_subject), '''') = '''' or']]),
    ('queue_checkmark_emails', array[
      ['''detail'', case when not coalesce((i->>''done'')::boolean, false) and coalesce((i->>''minutes'')::int, 0) > 0
                            then ''About '' || (i->>''minutes'') || '' min'' end,', '''detail'', null,'],
      ['v_name || '' is '' || v_minutes || '' minutes from its checkmark and 300+ MUN sponsors''', 'v_name || '' is '' || v_steps || '' step'' || case when v_steps = 1 then '''' else ''s'' end || '' from its blue checkmark'''],
      ['''Still '' || v_minutes || '' minutes to the checkmark and 300+ MUN sponsors for '' || v_name', 'v_name || '': '' || v_steps || '' step'' || case when v_steps = 1 then '''' else ''s'' end || '' left to the blue checkmark'''],
      ['jsonb_build_object(''label'', ''Time left'', ''value'', ''About **'' || v_minutes || '' minutes**''),
          ', ''],
      ['''What is left comes to about **'' || v_minutes || '' minutes** across **'' || v_steps::text || '' step'' || case when v_steps = 1 then '''' else ''s'' end || ''**. Here is your whole set-up, with how long each open step usually takes:''',
       '''You have **'' || v_steps::text || '' step'' || case when v_steps = 1 then '''' else ''s'' end || ''** left. Here is your whole set-up:'''],
      ['v_name || '' is about '' || v_minutes || '' minutes from its blue checkmark on Gavelling.', 'v_name || '' is '' || v_steps || '' step'' || case when v_steps = 1 then '''' else ''s'' end || '' from its blue checkmark on Gavelling.'],
      [' || '' ('' || (i->>''minutes'') || '' min)''', ''],
      ['''chip'', ''About '' || v_minutes || '' min left'',', '''chip'', v_steps || '' step'' || case when v_steps = 1 then '''' else ''s'' end || '' left'',']]),
    ('queue_sponsor_list_emails', array[
      ['''detail'', case when not coalesce((i->>''done'')::boolean, false) and coalesce((i->>''minutes'')::int, 0) > 0
                              then ''About '' || (i->>''minutes'') || '' min'' end,', '''detail'', null,'],
      ['''** is about **'' || v_minutes || '' minutes** from its blue checkmark:', '''** is **'' || v_steps || '' step'' || case when v_steps = 1 then '''' else ''s'' end || ''** from its blue checkmark:'],
      ['jsonb_build_object(''label'', ''Time left'', ''value'', ''About **'' || v_minutes || '' minutes**''),
        ', ''],
      ['v_name || '' is about '' || v_minutes || '' minutes from its blue checkmark.', 'v_name || '' is '' || v_steps || '' step'' || case when v_steps = 1 then '''' else ''s'' end || '' from its blue checkmark.'],
      ['''chip'', ''About '' || v_minutes || '' min left'',', '''chip'', v_steps || '' step'' || case when v_steps = 1 then '''' else ''s'' end || '' left'',']])
  ) as t(fn, reps) loop
    select pg_get_functiondef(oid) into strict d from pg_proc where pronamespace = 'public'::regnamespace and proname = e.fn;
    for i in 1 .. array_length(e.reps, 1) loop
      if position(e.reps[i][1] in d) = 0 then raise exception '% rule %: text not found', e.fn, i; end if;
      d := replace(d, e.reps[i][1], e.reps[i][2]);
    end loop;
    execute d;
  end loop;
end $x$;

-- ── Two separate unsubscribes, applied the same day ─────────────────────────────────────────────
-- Migrations: email_unsubscribe_news_and_conferences_apart, email_conferences_switch_grants,
-- profiles_select_back_to_columns_only (all in supabase_migrations.schema_migrations, with their text).
--   profiles.notify_email_conferences  = announcements and reminders from conferences
--   profiles.notify_email_marketing    = Gavelling's own news only
--   email_optouts.scope                = all | marketing (both lists) | news | conferences
--   apply_unsubscribe(token, scope): the mail app's button stops the list the last email came from.
--   email_outbox_fill_body_html_v2: a broadcast (email_send_id set) to somebody who stopped conferences is suppressed.
-- profiles is granted column by column to authenticated: never "grant select on public.profiles".
