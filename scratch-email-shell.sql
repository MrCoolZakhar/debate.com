-- scratch-email-shell.sql (19 Dec 2026, Peter: "centralised, modern, a well-designed professional
-- email that's actually a newsletter").
--
-- ONE shell for every email Gavelling itself sends (not the conference-branded card, which stays
-- gavelling_email_html): public.gv_mail_html(p jsonb) returns the whole document.
-- APPLIED 19 Dec 2026 (migration gv_mail_html_shell_v1 + in-place patches). Nothing calls it yet. Senders are switched to it one by one after Peter approves the test copies.
--
-- Keys of p (all optional except title):
--   preheader      hidden preview line (40-90 chars, pairs with the subject)
--   eyebrow        small gold line above the title
--   title          the H1
--   title_accent   one word or phrase after it in gold Georgia italic (the site's GoldWord)
--   greeting       "Hi Peter," (own paragraph above the lead)
--   lead           the first paragraph, larger (inline **bold** and [text](https://...) work)
--   conference     uuid: a conference hero (banner, its logo overlapping the edge, name, dates, place)
--   hero           {url, alt, href}: a full-width rounded picture
--   blocks         array, each one of:
--     {t:'p', text}                      paragraph
--     {t:'h2', text}                     section title
--     {t:'features', items:[{icon,title,text}]}      icon rows (icon = gavelling_email_icon_names_v2)
--     {t:'checklist', title?, done?, total?, items:[{title,text,done,url,icon}]}   set-up card
--     {t:'steps', title?, items:[{title,text}]}      numbered
--     {t:'note', eyebrow?, text}         gold-ruled aside
--     {t:'stat', value, label}           one big number
--     {t:'facts', items:[{label,value}]} two-column label / value rows (the MyMUN conference block)
--     {t:'image', url, alt, href?}
--     {t:'link', label, url}             bold underlined secondary action
--     {t:'divider'}
--   cta            {label, url}: the ONE filled button
--   cta_note       small line under the button
--   signoff        'peter' | 'christian' | 'founders' | 'team'
--   signoff_line   replaces "Reply to this email..." under the name
--   reason         "You are getting this because ..." (footer)
--   marketing      true: footer says unsubscribing does not stop application and payment emails
--   unsubscribe    url (default gavelling_email_unsub_mark(), swapped per address by the outbox trigger)
--   utm            campaign key: every gavelling.com link gets utm_source=email&utm_medium=email&utm_campaign=<key>

create or replace function public.gv_mail_html(p jsonb)
returns text
language plpgsql
stable
set search_path = public
as $fn$
declare
  SANS   constant text := '''Helvetica Neue'',Helvetica,Arial,sans-serif';
  SERIF  constant text := 'Georgia,''Times New Roman'',serif';
  INK    constant text := '#1C1410';
  SOFT   constant text := '#4A4238';
  MUTED  constant text := '#6E6456';
  FOREST constant text := '#1B3828';
  GOLD   constant text := '#EED98A';
  LABEL  constant text := '#8A6414';
  ACCENT constant text := '#B6871F';
  HAIR   constant text := '#ECE5D6';
  TINT   constant text := '#F7F3EA';
  PAGE   constant text := '#EDE7D8';
  BRAND  constant text := 'https://luruhkwrgisytejswlas.supabase.co/storage/v1/object/public/session-documents/email-assets/';
  v_body text := '';
  v_b jsonb; v_it jsonb; v_t text; v_i int; v_n int; v_done int; v_tot int; v_hair text;
  v_head text := ''; v_hero text := ''; v_conf record; v_disc text; v_banner text; v_meta text;
  v_btn text := ''; v_sign text := ''; v_foot text; v_pre text; v_doc text; v_utm text;
  v_who text; v_role text; v_pic text;
begin
  -- ── Conference hero: banner, logo disc over its lower edge, name, dates · place ──────────────
  if nullif(p->>'conference','') is not null then
    select acronym, full_name, logo_url, banner_url, email_theme, start_date, end_date, dates_tbd, city, country
      into v_conf from conferences where id = (p->>'conference')::uuid;
    if found then
      v_banner := public.gavelling_email_banner_url_v2(v_conf.banner_url, v_conf.email_theme);
      v_disc := public.gavelling_email_logo_disc_v2(v_conf.logo_url, 84, coalesce(v_conf.acronym, v_conf.full_name) || ' logo');
      v_meta := nullif(concat_ws(' &middot; ',
                  public.gavelling_email_esc(public.gavelling_email_dates_label(v_conf.start_date, v_conf.end_date, v_conf.dates_tbd)),
                  public.gavelling_email_esc(nullif(case when nullif(btrim(coalesce(v_conf.country,'')),'') is not null and coalesce(v_conf.city,'') ilike '%' || btrim(v_conf.country) || '%' then btrim(v_conf.city)
             else concat_ws(', ', nullif(btrim(coalesce(v_conf.city,'')),''), nullif(btrim(coalesce(v_conf.country,'')),'')) end, ''))), '');
      v_hero := '<tr><td class="g-pad" style="padding:8px 40px 0 40px;">'
        || case when v_banner is not null then
             '<div style="height:170px;max-height:170px;overflow:hidden;border-radius:16px;background-color:#E4DCC8;line-height:0;font-size:0;">'
             || '<img src="' || public.gavelling_email_esc(v_banner) || '" width="520" alt="" style="display:block;width:100%;max-width:520px;height:auto;border:0;border-radius:16px;" /></div>'
           else '' end
        || case when v_disc is not null then
             '<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:' || case when v_banner is not null then '-44px' else '0' end || ' auto 0 auto;"><tr>'
             || '<td class="g-ring" bgcolor="#FFFFFF" style="background-color:#FFFFFF;border-radius:50%;padding:4px;">' || v_disc || '</td></tr></table>'
           else '' end
        || '<div style="text-align:center;font-family:' || SANS || ';padding-top:10px;">'
        || '<div class="g-ink" style="font-size:17px;line-height:1.3;font-weight:bold;color:' || INK || ';">' || public.gavelling_email_esc(coalesce(nullif(btrim(v_conf.full_name),''), v_conf.acronym)) || '</div>'
        || case when v_meta is not null then '<div class="g-soft" style="font-size:13.5px;line-height:1.5;color:' || SOFT || ';padding-top:2px;">' || v_meta || '</div>' else '' end
        || '</div></td></tr>';
    end if;
  elsif jsonb_typeof(p->'hero') = 'object' and coalesce(p->'hero'->>'url','') ~* '^https://' then
    v_hero := '<tr><td class="g-pad" style="padding:8px 40px 0 40px;">'
      || case when nullif(p->'hero'->>'href','') is not null then '<a href="' || public.gavelling_email_esc(p->'hero'->>'href') || '" target="_blank" style="text-decoration:none;">' else '' end
      || '<img src="' || public.gavelling_email_esc(p->'hero'->>'url') || '" width="520" alt="' || public.gavelling_email_esc(coalesce(p->'hero'->>'alt','')) || '" style="display:block;width:100%;max-width:520px;height:auto;border:0;border-radius:16px;" />'
      || case when nullif(p->'hero'->>'href','') is not null then '</a>' else '' end
      || '</td></tr>';
  end if;

  -- ── Title block ───────────────────────────────────────────────────────────────────────────────
  v_head := '<tr><td class="g-pad" align="center" style="padding:' || case when v_hero <> '' then '26' else '34' end || 'px 40px 0 40px;font-family:' || SANS || ';text-align:center;">'
    || case when nullif(p->>'eyebrow','') is not null then
         '<div class="g-label" style="font-size:13px;line-height:1.4;font-weight:bold;color:' || LABEL || ';padding-bottom:10px;">' || public.gavelling_email_esc(p->>'eyebrow') || '</div>' else '' end
    || '<h1 class="g-h1 g-ink" style="margin:0;font-family:' || SANS || ';font-size:32px;line-height:1.15;font-weight:bold;letter-spacing:-0.015em;color:' || INK || ';">'
    || public.gavelling_email_esc(p->>'title')
    || case when nullif(p->>'title_accent','') is not null then
         ' <span class="g-accent" style="font-family:' || SERIF || ';font-style:italic;font-weight:normal;color:' || ACCENT || ';">' || public.gavelling_email_esc(p->>'title_accent') || '</span>' else '' end
    || '</h1>'
    || '</td></tr>'
    || '<tr><td class="g-pad" style="padding:26px 40px 0 40px;font-family:' || SANS || ';">'
    || case when nullif(p->>'greeting','') is not null then
         '<p class="g-ink" style="margin:0 0 10px 0;font-size:16px;line-height:1.6;color:' || INK || ';">' || public.gavelling_email_esc(p->>'greeting') || '</p>' else '' end
    || case when nullif(p->>'lead','') is not null then
         '<p class="g-ink" style="margin:0;font-size:16.5px;line-height:1.65;color:' || INK || ';">' || public.gavelling_email_inline_v2(p->>'lead') || '</p>' else '' end
    || '</td></tr>';

  -- ── Blocks ────────────────────────────────────────────────────────────────────────────────────
  for v_b in select b from jsonb_array_elements(coalesce(case when jsonb_typeof(p->'blocks') = 'array' then p->'blocks' end, '[]'::jsonb)) b loop
    v_t := v_b->>'t';

    if v_t = 'p' then
      v_body := v_body || '<tr><td class="g-pad g-ink" style="padding:16px 40px 0 40px;font-family:' || SANS || ';font-size:16px;line-height:1.65;color:' || INK || ';">'
        || replace(public.gavelling_email_inline_v2(v_b->>'text'), chr(10), '<br>') || '</td></tr>';

    elsif v_t = 'h2' then
      v_body := v_body || '<tr><td class="g-pad" style="padding:30px 40px 0 40px;font-family:' || SANS || ';">'
        || '<div class="g-ink" style="font-size:21px;line-height:1.3;font-weight:bold;letter-spacing:-0.01em;color:' || INK || ';">' || public.gavelling_email_esc(v_b->>'text') || '</div></td></tr>';

    elsif v_t = 'features' then
      v_i := 0;
      v_body := v_body || '<tr><td class="g-pad" style="padding:18px 40px 0 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">';
      for v_it in select x from jsonb_array_elements(coalesce(v_b->'items','[]'::jsonb)) x loop
        v_body := v_body || '<tr><td valign="top" width="52" style="width:52px;padding:' || case when v_i = 0 then '0' else '14' end || 'px 0 0 0;">'
          || public.gavelling_email_icon_html_v2(coalesce(v_it->>'icon','dot'), 40) || '</td>'
          || '<td valign="top" style="padding:' || case when v_i = 0 then '0' else '14' end || 'px 0 0 2px;font-family:' || SANS || ';">'
          || '<div class="g-ink" style="font-size:16px;line-height:1.4;font-weight:bold;color:' || INK || ';padding-top:1px;">' || public.gavelling_email_esc(v_it->>'title') || '</div>'
          || case when nullif(v_it->>'text','') is not null then '<div class="g-soft" style="font-size:14.5px;line-height:1.55;color:' || SOFT || ';padding-top:2px;">' || public.gavelling_email_inline_v2(v_it->>'text') || '</div>' else '' end
          || '</td></tr>';
        v_i := v_i + 1;
      end loop;
      v_body := v_body || '</table></td></tr>';

    elsif v_t = 'checklist' then
      v_done := coalesce((v_b->>'done')::int, (select count(*) from jsonb_array_elements(coalesce(v_b->'items','[]'::jsonb)) x where (x->>'done')::boolean));
      v_tot  := coalesce((v_b->>'total')::int, jsonb_array_length(coalesce(v_b->'items','[]'::jsonb)));
      v_body := v_body || '<tr><td class="g-pad" style="padding:22px 40px 0 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="g-tint" bgcolor="' || TINT || '" style="background-color:' || TINT || ';border-radius:16px;">'
        || '<tr><td style="padding:20px 22px 6px 22px;font-family:' || SANS || ';">'
        || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
        || '<td class="g-ink" style="font-size:15px;line-height:1.4;font-weight:bold;color:' || INK || ';">' || public.gavelling_email_esc(coalesce(nullif(v_b->>'title',''), 'Your set-up')) || '</td>'
        || '<td align="right" class="g-label" style="font-size:13px;line-height:1.4;font-weight:bold;color:' || LABEL || ';white-space:nowrap;">' || v_done || ' of ' || v_tot || ' done</td></tr></table>'
        -- progress bar: two cells, widths in percent (Outlook honours td widths)
        || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 4px 0;"><tr>'
        || case when v_tot > 0 and v_done > 0 then '<td width="' || greatest(1, round(100.0 * v_done / v_tot))::int || '%" height="6" class="g-bar" bgcolor="' || FOREST || '" style="height:6px;background-color:' || FOREST || ';border-radius:3px;font-size:0;line-height:0;">&nbsp;</td>' else '' end
        || case when v_tot > v_done then '<td height="6" class="g-track" bgcolor="#E4DCC8" style="height:6px;background-color:#E4DCC8;border-radius:3px;font-size:0;line-height:0;">&nbsp;</td>' else '' end
        || '</tr></table></td></tr>';
      v_i := 0;
      for v_it in select x from jsonb_array_elements(coalesce(v_b->'items','[]'::jsonb)) x loop
        v_hair := case when v_i = 0 then '' else 'border-top:1px solid #E7DFCD;' end;
        v_body := v_body || '<tr><td style="padding:0 22px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
          || '<td valign="top" width="44" class="g-hair" style="width:44px;' || v_hair || 'padding:12px 0;">'
          || public.gavelling_email_icon_html_v2(case when (v_it->>'done')::boolean then 'done' else coalesce(nullif(v_it->>'icon',''),'dot') end, 32) || '</td>'
          || '<td valign="middle" class="g-hair" style="' || v_hair || 'padding:12px 0 12px 4px;font-family:' || SANS || ';">'
          || '<div class="g-ink" style="font-size:15px;line-height:1.4;font-weight:bold;color:' || INK || ';' || case when (v_it->>'done')::boolean then 'opacity:0.55;text-decoration:line-through;' else '' end || '">'
          || case when nullif(v_it->>'url','') is not null and not coalesce((v_it->>'done')::boolean, false)
               then '<a href="' || public.gavelling_email_esc(v_it->>'url') || '" target="_blank" class="g-ink" style="color:' || INK || ';text-decoration:none;">' || public.gavelling_email_esc(v_it->>'title') || '</a>'
               else public.gavelling_email_esc(v_it->>'title') end || '</div>'
          || case when nullif(v_it->>'text','') is not null and not coalesce((v_it->>'done')::boolean, false) then '<div class="g-soft" style="font-size:13.5px;line-height:1.5;color:' || SOFT || ';padding-top:2px;">' || public.gavelling_email_inline_v2(v_it->>'text') || '</div>' else '' end
          || '</td>'
          || '<td valign="middle" width="20" align="right" class="g-hair" style="width:20px;' || v_hair || 'padding:12px 0;font-family:' || SANS || ';font-size:18px;color:' || ACCENT || ';">'
          || case when nullif(v_it->>'url','') is not null and not coalesce((v_it->>'done')::boolean, false) then '<a href="' || public.gavelling_email_esc(v_it->>'url') || '" target="_blank" style="color:' || ACCENT || ';text-decoration:none;">&#8250;</a>' else '&nbsp;' end
          || '</td></tr></table></td></tr>';
        v_i := v_i + 1;
      end loop;
      v_body := v_body || '<tr><td style="height:10px;line-height:10px;font-size:0;">&nbsp;</td></tr></table></td></tr>';

    elsif v_t = 'steps' then
      v_i := 0;
      v_body := v_body || '<tr><td class="g-pad" style="padding:22px 40px 0 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="g-tint" bgcolor="' || TINT || '" style="background-color:' || TINT || ';border-radius:16px;"><tr><td style="padding:20px 22px 4px 22px;">'
        || case when nullif(v_b->>'title','') is not null then '<div class="g-label" style="font-family:' || SANS || ';font-size:13px;font-weight:bold;color:' || LABEL || ';padding-bottom:14px;">' || public.gavelling_email_esc(v_b->>'title') || '</div>' else '' end
        || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">';
      for v_it in select x from jsonb_array_elements(coalesce(v_b->'items','[]'::jsonb)) x loop
        v_i := v_i + 1;
        v_body := v_body || '<tr><td valign="top" width="42" style="width:42px;padding:0 0 16px 0;">'
          || '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="28" height="28" align="center" valign="middle" bgcolor="' || FOREST || '" class="g-btn" style="width:28px;height:28px;background-color:' || FOREST || ';border-radius:14px;font-family:' || SANS || ';font-size:13px;font-weight:bold;color:' || GOLD || ';line-height:28px;">' || v_i || '</td></tr></table></td>'
          || '<td valign="top" style="padding:3px 0 16px 0;font-family:' || SANS || ';">'
          || '<div class="g-ink" style="font-size:15.5px;line-height:1.4;font-weight:bold;color:' || INK || ';">' || public.gavelling_email_esc(v_it->>'title') || '</div>'
          || case when nullif(v_it->>'text','') is not null then '<div class="g-soft" style="font-size:14px;line-height:1.55;color:' || SOFT || ';padding-top:3px;">' || public.gavelling_email_inline_v2(v_it->>'text') || '</div>' else '' end
          || '</td></tr>';
      end loop;
      v_body := v_body || '</table></td></tr></table></td></tr>';

    elsif v_t = 'note' then
      v_body := v_body || '<tr><td class="g-pad" style="padding:24px 40px 0 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
        || '<td width="3" bgcolor="#C9A63A" style="width:3px;background-color:#C9A63A;border-radius:2px;font-size:0;line-height:0;">&nbsp;</td>'
        || '<td style="padding:2px 0 2px 18px;font-family:' || SANS || ';">'
        || case when nullif(v_b->>'eyebrow','') is not null then '<div class="g-label" style="font-size:13px;line-height:1.4;font-weight:bold;color:' || LABEL || ';padding-bottom:4px;">' || public.gavelling_email_esc(v_b->>'eyebrow') || '</div>' else '' end
        || '<div class="g-ink" style="font-size:15.5px;line-height:1.6;color:' || INK || ';">' || replace(public.gavelling_email_inline_v2(v_b->>'text'), chr(10), '<br>') || '</div>'
        || '</td></tr></table></td></tr>';

    elsif v_t = 'stat' then
      v_body := v_body || '<tr><td class="g-pad" align="center" style="padding:26px 40px 0 40px;font-family:' || SANS || ';">'
        || '<div class="g-ink" style="font-size:52px;line-height:1;font-weight:bold;letter-spacing:-0.03em;color:' || FOREST || ';">' || public.gavelling_email_esc(v_b->>'value') || '</div>'
        || '<div class="g-soft" style="font-size:14.5px;line-height:1.5;color:' || SOFT || ';padding-top:8px;">' || public.gavelling_email_inline_v2(v_b->>'label') || '</div></td></tr>';

    elsif v_t = 'facts' then
      v_i := 0;
      v_body := v_body || '<tr><td class="g-pad" style="padding:20px 40px 0 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="g-hair" style="border-top:1px solid ' || HAIR || ';border-bottom:1px solid ' || HAIR || ';">';
      for v_it in select x from jsonb_array_elements(coalesce(v_b->'items','[]'::jsonb)) x loop
        v_hair := case when v_i = 0 then '' else 'border-top:1px solid ' || HAIR || ';' end;
        v_body := v_body || '<tr><td class="g-hair g-soft" style="' || v_hair || 'padding:12px 12px 12px 0;font-family:' || SANS || ';font-size:14px;line-height:1.4;color:' || SOFT || ';">' || public.gavelling_email_esc(v_it->>'label') || '</td>'
          || '<td align="right" class="g-hair g-ink" style="' || v_hair || 'padding:12px 0;font-family:' || SANS || ';font-size:15.5px;line-height:1.4;font-weight:bold;color:' || INK || ';">' || public.gavelling_email_inline_v2(v_it->>'value') || '</td></tr>';
        v_i := v_i + 1;
      end loop;
      v_body := v_body || '</table></td></tr>';

    elsif v_t = 'image' and coalesce(v_b->>'url','') ~* '^https://' then
      v_body := v_body || '<tr><td class="g-pad" style="padding:24px 40px 0 40px;">'
        || case when nullif(v_b->>'href','') is not null then '<a href="' || public.gavelling_email_esc(v_b->>'href') || '" target="_blank">' else '' end
        || '<img src="' || public.gavelling_email_esc(v_b->>'url') || '" width="520" alt="' || public.gavelling_email_esc(coalesce(v_b->>'alt','')) || '" style="display:block;width:100%;max-width:520px;height:auto;border:1px solid ' || HAIR || ';border-radius:14px;" />'
        || case when nullif(v_b->>'href','') is not null then '</a>' else '' end || '</td></tr>';

    elsif v_t = 'link' then
      v_body := v_body || '<tr><td class="g-pad" style="padding:16px 40px 0 40px;font-family:' || SANS || ';font-size:16px;line-height:1.5;">'
        || '<a href="' || public.gavelling_email_esc(v_b->>'url') || '" target="_blank" class="g-link" style="color:' || FOREST || ';font-weight:bold;text-decoration:underline;">' || public.gavelling_email_esc(v_b->>'label') || '</a></td></tr>';

    elsif v_t = 'divider' then
      v_body := v_body || '<tr><td class="g-pad" style="padding:30px 40px 0 40px;"><div class="g-hair" style="border-top:1px solid ' || HAIR || ';font-size:0;line-height:0;">&nbsp;</div></td></tr>';
    end if;
  end loop;

  -- ── The one button ────────────────────────────────────────────────────────────────────────────
  if jsonb_typeof(p->'cta') = 'object' and nullif(p->'cta'->>'url','') is not null and nullif(p->'cta'->>'label','') is not null then
    v_btn := '<tr><td class="g-pad" align="center" style="padding:32px 40px 0 40px;text-align:center;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;"><tr>'
      || '<td align="center" bgcolor="' || FOREST || '" class="g-btn" style="background-color:' || FOREST || ';border-radius:12px;">'
      || '<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="' || public.gavelling_email_esc(p->'cta'->>'url') || '" style="height:52px;v-text-anchor:middle;width:280px;" arcsize="23%" stroke="f" fillcolor="' || FOREST || '"><center style="color:' || GOLD || ';font-family:Helvetica,Arial,sans-serif;font-size:16px;font-weight:bold;">' || public.gavelling_email_esc(p->'cta'->>'label') || '</center></v:roundrect><![endif]-->'
      || '<!--[if !mso]><!--><a href="' || public.gavelling_email_esc(p->'cta'->>'url') || '" target="_blank" class="g-btn-a" style="display:inline-block;padding:16px 30px;font-family:' || SANS || ';font-size:16px;line-height:20px;font-weight:bold;color:' || GOLD || ';text-decoration:none;border-radius:12px;">' || public.gavelling_email_esc(p->'cta'->>'label') || '&nbsp;&nbsp;&#8594;</a><!--<![endif]-->'
      || '</td></tr></table>'
      || case when nullif(p->>'cta_note','') is not null then '<div class="g-muted" style="font-family:' || SANS || ';font-size:13px;line-height:1.5;color:' || MUTED || ';padding-top:10px;">' || public.gavelling_email_inline_v2(p->>'cta_note') || '</div>' else '' end
      || '</td></tr>';
  end if;

  -- ── Sign-off: a person, with a face ───────────────────────────────────────────────────────────
  if coalesce(p->>'signoff','') in ('peter','christian','founders','team') then
    v_who := case p->>'signoff' when 'peter' then 'Peter Zakhar' when 'christian' then 'Christian Galindo' when 'founders' then 'Peter and Christian' else 'The Gavelling team' end;
    v_role := case p->>'signoff' when 'team' then 'gavelling.com' when 'founders' then 'Founders of Gavelling' else 'Co-founder, Gavelling' end;
    v_pic := case p->>'signoff'
      when 'peter' then '<img src="' || BRAND || 'founder-peter.png" width="52" height="52" alt="Peter" style="display:block;width:52px;height:52px;border-radius:50%;border:0;" />'
      when 'christian' then '<img src="' || BRAND || 'founder-christian.png" width="52" height="52" alt="Christian" style="display:block;width:52px;height:52px;border-radius:50%;border:0;" />'
      when 'founders' then '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td><img src="' || BRAND || 'founder-peter.png" width="48" height="48" alt="Peter" style="display:block;width:48px;height:48px;border-radius:50%;border:2px solid #FFFFFF;" /></td><td style="padding-left:0;"><img src="' || BRAND || 'founder-christian.png" width="48" height="48" alt="Christian" style="display:block;width:48px;height:48px;border-radius:50%;border:2px solid #FFFFFF;margin-left:-12px;" /></td></tr></table>'
      else '<img src="' || BRAND || 'brand-v1/mark-96.png" width="48" height="48" alt="" style="display:block;width:48px;height:48px;border:0;" />' end;
    v_sign := '<tr><td class="g-pad" style="padding:34px 40px 0 40px;"><div class="g-hair" style="border-top:1px solid ' || HAIR || ';padding-top:24px;">'
      || '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>'
      || '<td valign="middle" style="padding-right:14px;">' || v_pic || '</td>'
      || '<td valign="middle" style="font-family:' || SANS || ';">'
      || '<div class="g-ink" style="font-size:15.5px;line-height:1.35;font-weight:bold;color:' || INK || ';">' || v_who || '</div>'
      || '<div class="g-soft" style="font-size:13.5px;line-height:1.45;color:' || SOFT || ';">' || v_role || '</div>'
      || '</td></tr></table>'
      || '<div class="g-soft" style="font-family:' || SANS || ';font-size:14px;line-height:1.6;color:' || SOFT || ';padding-top:14px;">'
      || public.gavelling_email_inline_v2(coalesce(nullif(p->>'signoff_line',''), 'Reply to this email. It comes straight to us, and we answer every one ourselves.'))
      || '</div></div></td></tr>';
  end if;

  -- ── Preheader ─────────────────────────────────────────────────────────────────────────────────
  v_pre := coalesce(nullif(p->>'preheader',''), '');

  -- ── Footer (on the page, under the card) ──────────────────────────────────────────────────────
  v_foot := '<tr><td align="center" style="padding:26px 24px 0 24px;">'
    || '<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr>'
    || '<td style="padding:0 5px;"><a href="https://www.instagram.com/wearegavelling/" target="_blank"><img src="' || BRAND || 'brand-v1/instagram.png" width="30" height="30" alt="Instagram" style="display:block;width:30px;height:30px;border:0;" /></a></td>'
    || '<td style="padding:0 5px;"><a href="https://www.linkedin.com/company/gavelling/" target="_blank"><img src="' || BRAND || 'brand-v1/linkedin.png" width="30" height="30" alt="LinkedIn" style="display:block;width:30px;height:30px;border:0;" /></a></td>'
    || '<td style="padding:0 5px;"><a href="https://gavelling.com" target="_blank"><img src="' || BRAND || 'brand-v1/website.png" width="30" height="30" alt="gavelling.com" style="display:block;width:30px;height:30px;border:0;" /></a></td>'
    || '</tr></table>'
    || '<div class="g-muted" style="font-family:' || SANS || ';font-size:12.5px;line-height:1.7;color:' || MUTED || ';padding-top:14px;max-width:460px;">'
    || case when nullif(p->>'reason','') is not null then public.gavelling_email_esc(p->>'reason') || '<br>' else '' end
    || '<a href="https://gavelling.com/account/profile" target="_blank" class="g-muted" style="color:' || MUTED || ';text-decoration:underline;">Email preferences</a> &middot; '
    || '<a href="' || public.gavelling_email_esc(coalesce(nullif(p->>'unsubscribe',''), public.gavelling_email_unsub_mark())) || '" target="_blank" class="g-muted" style="color:' || MUTED || ';text-decoration:underline;">Unsubscribe</a>'
    || case when coalesce((p->>'marketing')::boolean, false) then '<br>Unsubscribing never stops emails about your applications and payments.' else '' end
    || '</div>'
    || '<div class="g-muted" style="font-family:' || SANS || ';font-size:11.5px;line-height:1.65;color:' || MUTED || ';padding-top:12px;">Gavelling Ltd &middot; Registered in England &amp; Wales no. 17337652<br>Flat 33 Doughty Court, Prusom Street, London E1W 3RT</div>'
    || '</td></tr>';

  v_doc := '<!doctype html><html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="utf-8">'
    || '<meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="x-apple-disable-message-reformatting">'
    || '<meta name="format-detection" content="telephone=no,address=no,email=no,date=no">'
    || '<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">'
    || '<title>' || public.gavelling_email_esc(p->>'title') || '</title>'
    || '<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->'
    || '<style>:root{color-scheme:light dark;supported-color-schemes:light dark;}body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}img{border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic;}'
    || '@media only screen and (max-width:620px){.g-pad{padding-left:22px !important;padding-right:22px !important;}.g-h1{font-size:27px !important;}.g-card{border-radius:0 !important;}.g-outer{padding:20px 0 28px 0 !important;}}'
    || '@media (prefers-color-scheme: dark){body,.g-page{background-color:#0F0E0B !important;}.g-card{background-color:#1D1B16 !important;border-color:#34302A !important;}.g-tint{background-color:#26231C !important;}.g-hair{border-color:#34302A !important;}'
    || '.g-ink,.g-ink a,.g-ink strong{color:#F3EFE6 !important;}.g-soft{color:#CFC7B8 !important;}.g-muted,.g-muted a{color:#A79D8D !important;}.g-label{color:#E2C97A !important;}.g-accent{color:#E2C97A !important;}.g-link,.e-link{color:#BFD8C6 !important;}.g-btn{background-color:#2F5A40 !important;}.g-ring{background-color:#1D1B16 !important;}.g-bar{background-color:#8DBE9C !important;}.g-track{background-color:#3A362E !important;}.g-logo-light{display:none !important;}}'
    || '[data-ogsc] .g-page{background-color:#0F0E0B !important;}[data-ogsc] .g-card{background-color:#1D1B16 !important;}[data-ogsc] .g-ink{color:#F3EFE6 !important;}[data-ogsc] .g-soft{color:#CFC7B8 !important;}[data-ogsc] .g-btn{background-color:#2F5A40 !important;}'
    || '</style></head>'
    || '<body class="g-page" style="margin:0;padding:0;background-color:' || PAGE || ';">'
    || case when v_pre <> '' then '<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">' || public.gavelling_email_esc(v_pre) || repeat('&#847;&zwnj;&nbsp;', 90) || '</div>' else '' end
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="g-page" bgcolor="' || PAGE || '" style="background-color:' || PAGE || ';"><tr><td align="center" class="g-outer" style="padding:28px 12px 40px 12px;">'
    || '<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td><![endif]-->'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">'
    -- logo row above the card, like a masthead
    || '<tr><td align="center" style="padding:0 0 18px 0;"><a href="https://gavelling.com" target="_blank" style="text-decoration:none;"><img src="' || BRAND || 'brand-v1/lockup-360.png" width="180" alt="Gavelling" style="display:block;width:180px;height:auto;border:0;font-family:' || SANS || ';font-size:20px;font-weight:bold;color:' || FOREST || ';" /></a></td></tr>'
    || '<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="g-card" bgcolor="#FFFFFF" style="background-color:#FFFFFF;border:1px solid #E4DCC8;border-radius:20px;box-shadow:0 1px 2px rgba(27,56,40,0.05),0 22px 44px -28px rgba(27,56,40,0.35);">'
    || v_hero || v_head || v_body || v_btn || v_sign
    || '<tr><td style="height:36px;line-height:36px;font-size:0;">&nbsp;</td></tr>'
    || '</table></td></tr>'
    || v_foot
    || '</table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>';

  -- Every gavelling.com link carries the campaign, so the site's traffic sources can tell emails apart.
  v_utm := nullif(regexp_replace(coalesce(p->>'utm',''), '[^a-z0-9_-]', '', 'g'), '');
  if v_utm is not null then
    v_doc := regexp_replace(v_doc,
      'href="(https://gavelling\.com(?:/(?!unsubscribe|account/profile)[^"?#]*)?)(\?[^"#]*)?"',
      'href="\1\2' || '__UTM__' || '"', 'g');
    v_doc := regexp_replace(v_doc, '(\?[^"#]*)__UTM__', '\1&amp;utm_source=email&amp;utm_medium=email&amp;utm_campaign=' || v_utm, 'g');
    v_doc := replace(v_doc, '__UTM__', '?utm_source=email&amp;utm_medium=email&amp;utm_campaign=' || v_utm);
  end if;
  return v_doc;
end
$fn$;

revoke all on function public.gv_mail_html(jsonb) from public, anon, authenticated;
