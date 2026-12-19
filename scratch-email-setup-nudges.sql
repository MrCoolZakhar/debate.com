-- scratch-email-setup-nudges.sql (19 Dec 2026): the organiser set-up emails rebuilt on gv_mail_html.
-- gv_mail_setup_nudge(conference, code, first name) -> {subject, preheader, html}
-- Same codes and the same copy as the edge function send-setup-nudges v14:
--   1 draft day 1 · 3 / 7 / 14 / 30 reminders · 100 published · 103 / 107 / 114 / 130 · -7 one week · -1 tomorrow
-- APPLIED 19 Dec 2026 (migration gv_mail_setup_nudge_v1). Nothing calls it yet; send-setup-nudges switches to it only after Peter approves the test copies.

create or replace function public.gv_mail_setup_nudge(p_conference uuid, p_code int, p_first_name text default null)
returns jsonb
language plpgsql
stable
set search_path = public
as $fn$
declare
  s jsonb := public.conference_setup_status(p_conference);
  c record;
  v_name text; v_short text; v_dash text; v_page text; v_hi text;
  v_body int; v_live boolean;
  v_items jsonb := '[]'::jsonb; v_pending int := 0; v_total int := 0; v_done int := 0; v_it jsonb;
  v_check jsonb; v_eco jsonb; v_p jsonb; v_subject text; v_pre text;
  v_phone constant text := '+44 7478 115292';
  v_book  constant text := 'https://calendar.app.google/BcqN5hQf8a8yBaCj9';
  v_reason text;
begin
  select id, slug, acronym, full_name, is_public, start_date into c from conferences where id = p_conference;
  if not found or s is null then return null; end if;
  v_name  := coalesce(nullif(btrim(s->>'display_name'),''), nullif(btrim(c.acronym),''), c.full_name);
  v_short := coalesce(nullif(btrim(c.acronym),''), v_name);
  v_dash  := 'https://gavelling.com/manage/' || c.slug;
  v_page  := 'https://gavelling.com/conferences/' || c.slug;
  v_hi    := case when nullif(btrim(coalesce(p_first_name,'')),'') is not null then 'Hi ' || btrim(p_first_name) || ',' else 'Hi,' end;
  v_live  := coalesce(c.is_public, false);
  v_body  := case when p_code < 0 then p_code when p_code = 100 then 0 when p_code > 100 then p_code - 100 else p_code end;

  for v_it in select x from jsonb_array_elements(coalesce(s->'items','[]'::jsonb)) x loop
    if v_it->>'key' = 'publish' and v_live then continue; end if;
    v_total := v_total + 1;
    if (v_it->>'done')::boolean then v_done := v_done + 1; else v_pending := v_pending + 1; end if;
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'title', v_it->>'title',
      'text', (v_it->>'todo') || case when (v_it->>'minutes') is not null then ' About ' || (v_it->>'minutes') || ' min.' else '' end,
      'done', (v_it->>'done')::boolean,
      'url', v_dash || coalesce(v_it->>'href',''),
      'icon', case v_it->>'key' when 'page' then 'page' when 'committees' then 'committees' when 'financials' then 'payments'
                when 'applications' then 'applications' when 'communications' then 'email' when 'chairs' then 'chairs'
                when 'store' then 'globe' when 'publish' then 'publish' when 'share' then 'invites' else 'dot' end));
  end loop;
  -- unfinished first, finished after, so the eye lands on what is left
  select coalesce(jsonb_agg(x order by (x->>'done')::boolean, ord), '[]'::jsonb) into v_items
    from jsonb_array_elements(v_items) with ordinality t(x, ord);

  v_check := jsonb_build_object('t','checklist','title', v_short || ' set-up','done',v_done,'total',v_total,'items',v_items);
  v_eco := jsonb_build_object('t','features','items', jsonb_build_array(
    jsonb_build_object('icon','payments','title','Take payments','text','Delegate fees, phased pricing, vouchers and invoices, straight to your account.'),
    jsonb_build_object('icon','applications','title','Applications and allocations','text','Country and committee preferences, delegations, and suggested seats that respect them.'),
    jsonb_build_object('icon','sessions','title','Run every committee live','text','Speakers lists, motions, caucuses and voting, in the room.'),
    jsonb_build_object('icon','live','title','Watch it from one screen','text','Every committee''s live status during the conference.')));
  v_reason := 'You are getting this because you organise ' || v_name || ' on Gavelling.';

  if v_body = 0 then
    v_subject := 'Congratulations on publishing ' || v_name;
    v_pre := v_name || ' is live on Gavelling. Here is what to do next.';
    v_p := jsonb_build_object('eyebrow','You are live','title','Congratulations on publishing','title_accent',v_short,
      'lead','Peter here. I saw **' || v_name || '** go live and wanted to say congratulations properly. Getting published is the hard part, and your page is now in front of delegates looking for somewhere to go.',
      'blocks', jsonb_build_array(
        jsonb_build_object('t','link','label','See your public page','url',v_page),
        jsonb_build_object('t','note','eyebrow','Free for organisers','text','No listing fee, no per-delegate cut and no commission on what you collect. Everything below is included.'),
        v_eco)
        || case when v_pending > 0 then jsonb_build_array(jsonb_build_object('t','p','text','A few things are still open. None of them stop applications, but each one makes the weekend easier to run.'), v_check)
                else jsonb_build_array(jsonb_build_object('t','p','text','**Your set-up is complete too**, so nothing is outstanding. ' || v_name || ' is ready for delegates.')) end,
      'cta', jsonb_build_object('label','Open your dashboard','url',v_dash),
      'signoff','peter','signoff_line','Reply to this email or text me on ' || v_phone || '. We answer every one ourselves.');

  elsif v_body = 1 then
    v_subject := 'Thanks for setting up ' || v_name;
    v_pre := case when v_pending > 0 then v_done || ' of ' || v_total || ' steps done. Here is what is left.' else 'You are all set. Here is what Gavelling does for you.' end;
    v_p := jsonb_build_object('eyebrow','Welcome to Gavelling','title','Thanks for setting up','title_accent',v_short,
      'lead','Peter and Christian here, we build Gavelling. Thank you for starting **' || v_name || '** with us.',
      'blocks', jsonb_build_array(
        jsonb_build_object('t','note','eyebrow','Free for organisers','text','No listing fee, no per-delegate cut and no commission on what you collect. Here is what you can run from your dashboard.'),
        v_eco)
        || case when v_pending > 0 then jsonb_build_array(v_check)
                else jsonb_build_array(jsonb_build_object('t','p','text','**And you are already set up.** ' || v_name || ' is ready to take applications.')) end,
      'cta', jsonb_build_object('label', case when v_pending > 0 then 'Finish setting up' else 'Open your dashboard' end,'url',v_dash),
      'signoff','founders','signoff_line','Reply to this email or text Peter on ' || v_phone || '. We answer every one ourselves.');

  elsif v_body = 3 then
    v_subject := v_name || ': a few things left to finish';
    v_pre := v_pending || ' step' || case when v_pending = 1 then '' else 's' end || ' left, most take a couple of minutes.';
    v_p := jsonb_build_object('eyebrow','Your set-up','title','A few things left on','title_accent',v_short,
      'lead','Quick one. **' || v_name || '** is not fully set up yet, and each of these makes it easier to run once delegates start arriving.',
      'blocks', jsonb_build_array(v_check),
      'cta', jsonb_build_object('label','Pick up where you left off','url',v_dash),
      'signoff','peter','signoff_line','If one of these is the blocker, tell me which and I will sort it with you. Reply, or text me on ' || v_phone || '.');

  elsif v_body = 7 then
    v_subject := 'Still ' || v_pending || ' thing' || case when v_pending = 1 then '' else 's' end || ' to finish on ' || v_name;
    v_pre := case when v_live then 'A finished page turns visitors into applicants.' else 'An unfinished page is why conferences miss applications.' end;
    v_p := jsonb_build_object('eyebrow','One week on','title','Nearly there with','title_accent',v_short,
      'lead','A week on, and **' || v_name || '** still has a few gaps. Not chasing you: ' || case when v_live then 'a half-finished page is the main reason listed conferences do not convert the delegates who find them' else 'an unfinished page is the main reason conferences do not get applications' end || ', and yours is close.',
      'blocks', jsonb_build_array(v_check),
      'cta', jsonb_build_object('label','Finish your page','url',v_dash),
      'signoff','christian','signoff_line','Happy to look over it with you and say what I would change. Just reply to this email.');

  elsif v_body = 14 then
    v_subject := v_name || ': want to run through it together?';
    v_pre := 'Fifteen minutes with us and your conference is ready.';
    v_p := jsonb_build_object('eyebrow','Two weeks in','title','Want to run through','title_accent','it together?',
      'lead','It has been a couple of weeks, so we thought we would check in on **' || v_name || '** properly rather than send another reminder. Here is what you get, at no cost to you as an organiser.',
      'blocks', jsonb_build_array(v_eco)
        || case when v_pending > 0 then jsonb_build_array(v_check)
                else jsonb_build_array(jsonb_build_object('t','p','text','**' || v_name || '** is fully set up, so nothing is outstanding.')) end,
      'cta', jsonb_build_object('label','Book a call with us','url',v_book),
      'cta_note','Or text Peter on ' || v_phone || '.',
      'signoff','founders');

  elsif v_body = -7 then
    v_subject := 'One week until ' || v_name;
    v_pre := 'Congratulations. Here is how to run the weekend on Gavelling.';
    v_p := jsonb_build_object('conference', p_conference, 'eyebrow','One week to go','title','The countdown for','title_accent',v_short,
      'lead', v_name || ' opens ' || coalesce('on ' || to_char(c.start_date, 'FMDay FMDD FMMonth'), 'next week') || '. Before the week runs away with you: congratulations. Most people who talk about organising a conference never get this far. You have.',
      'blocks', jsonb_build_array(
        jsonb_build_object('t','h2','text','Run the weekend on Gavelling'),
        jsonb_build_object('t','features','items', jsonb_build_array(
          jsonb_build_object('icon','invites','title','Send your delegates their seats','text','One click on [Committees](' || v_dash || '/committees) emails every allocated delegate their committee, country and joining link. Do it this week.'),
          jsonb_build_object('icon','sessions','title','Run every committee live','text','Speakers lists, caucuses, motions and voting in [Gavelling Sessions](https://gavelling.com/sessions).'),
          jsonb_build_object('icon','live','title','Watch the whole conference','text','Your [live dashboard](' || v_dash || '/live) shows every committee, who is in the room and who is speaking.'),
          jsonb_build_object('icon','checkin','title','Check delegates in','text','Mark attendance in [Applications](' || v_dash || '/applications), so you know who actually came.'),
          jsonb_build_object('icon','award','title','Give out awards','text','They land on each delegate''s MUN CV, so their weekend follows them.'),
          jsonb_build_object('icon','secretariat','title','Bring your secretariat in','text','Give them access in [Organisers](' || v_dash || '/settings?tab=organizers) so they can check people in from their own phones.')))),
      'cta', jsonb_build_object('label','Open your dashboard','url',v_dash),
      'cta_note','Want a walk-through of the chair tools first? [Book a run-through](' || v_book || ').',
      'signoff','peter','signoff_line','Good luck. Text me on ' || v_phone || ' if anything comes up.');

  elsif v_body = -1 then
    v_subject := v_name || ' starts tomorrow: the short version';
    v_pre := 'The whole day in five steps, so nobody works it out on the morning.';
    v_p := jsonb_build_object('conference', p_conference, 'eyebrow','Tomorrow','title', v_short || ' starts','title_accent','tomorrow',
      'lead','Big day. Here is the whole thing in five steps, so nobody has to work it out on the morning.',
      'blocks', jsonb_build_array(
        jsonb_build_object('t','steps','title','On the day','items', jsonb_build_array(
          jsonb_build_object('title','Send the delegate invites, if you have not','text','One click on [Committees](' || v_dash || '/committees) emails every delegate their committee, country and joining link.'),
          jsonb_build_object('title','Chairs open their committee','text','Each chair runs their room from [Gavelling Sessions](https://gavelling.com/sessions), in the browser. Nothing to install.'),
          jsonb_build_object('title','Check delegates in as they arrive','text','Mark attendance in [Applications](' || v_dash || '/applications) for a real register.'),
          jsonb_build_object('title','Give your secretariat access','text','Add them in [Organisers](' || v_dash || '/settings?tab=organizers) so one person is not holding the whole door.'),
          jsonb_build_object('title','Watch it from one screen','text','Your [live dashboard](' || v_dash || '/live) shows every committee at once. Record awards while you remember who earned them.'))),
        jsonb_build_object('t','note','eyebrow','The one thing to do tonight','text','Make sure every chair has opened Sessions once. A chair meeting the tool for the first time in front of forty delegates is the only avoidable problem here.')),
      'cta', jsonb_build_object('label','Open Gavelling Sessions','url','https://gavelling.com/sessions'),
      'signoff','peter','signoff_line','We are around all weekend. Text me on ' || v_phone || ' and it will be me on the other end. Have a brilliant conference.');

  else
    v_subject := 'Last one about ' || v_name || ': what could we do better?';
    v_pre := 'This is the last set-up email. One question before we go.';
    v_p := jsonb_build_object('eyebrow','The last one','title','What could we','title_accent','do better?',
      'lead','This is the last email we will send about **' || v_name || '**. We are not going to keep nudging.',
      'blocks', jsonb_build_array(
        jsonb_build_object('t','p','text', case when v_live
          then 'It has been a month and a few things are still unfinished. That is fine, conferences get busy. But if something about Gavelling got in the way, a confusing step, something we do not do, something that broke, we would really like to know. We read every reply.'
          else 'It has been a month and it has not opened to delegates yet. That is fine, plans change. But if something about Gavelling got in the way, a confusing step, something we do not do, something that broke, we would really like to know. We read every reply.' end))
        || case when v_pending > 0 then jsonb_build_array(v_check) else '[]'::jsonb end,
      'cta', jsonb_build_object('label','Book a call','url',v_book),
      'cta_note','Or just reply to this email. Either way, thanks for giving us a go.',
      'signoff','peter');
  end if;

  v_p := v_p || jsonb_build_object('conference', p_conference, 'greeting', v_hi, 'preheader', v_pre, 'reason', v_reason,
    'utm', 'setup-' || replace(p_code::text, '-', 'm'));
  return jsonb_build_object('subject', v_subject, 'preheader', v_pre,
    'html', replace(public.gv_mail_html(v_p),
      '>Email preferences</a>',
      '>Email preferences</a> &middot; <a href="' || v_dash || '/settings?tab=organizers" target="_blank" class="g-muted" style="color:#6E6456;text-decoration:underline;">Turn off set-up emails</a>'));
end
$fn$;

revoke all on function public.gv_mail_setup_nudge(uuid, int, text) from public, anon, authenticated;
