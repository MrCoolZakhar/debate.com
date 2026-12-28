-- One layout for every Gavelling email, with a different centrepiece in each (Peter, 28 Dec 2026).
-- Pure: JSON in, HTML out, no table is read. Keys:
--   subject, preheader, photo{url,alt}, logo{url,alt}, wash (colour behind the centrepiece),
--   art{kind: number|flag|face|ticket|receipt|code|team|chair|leaf|card|search|picture|board, ...}, center (true = centred words),
--   title, text[], facts[{label,value}], cta{label,url}, cta_note,
--   after[{kind: tool|wide|words|list|confs|rows|pair|line, ...}], sign{who: peter|christian|founders, line}, reason, foot[{label,url}], utm
create or replace function public.gv_mail_avatar(p jsonb, p_px int) returns text language sql immutable as $f$
  select case when coalesce(p->>'pic','') ~* '^https://' then
    '<img src="' || public.gavelling_email_esc(p->>'pic') || '" width="' || p_px || '" height="' || p_px || '" alt="' || public.gavelling_email_esc(coalesce(p->>'name','')) || '" style="display:block;width:' || p_px || 'px;height:' || p_px || 'px;border-radius:50%;object-fit:cover;border:4px solid #FFFFFF;background-color:#FFFFFF;" />'
  else '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" valign="middle" width="' || p_px || '" height="' || p_px || '" bgcolor="' || coalesce(p->>'tint','#D9C9A3') || '" style="width:' || p_px || 'px;height:' || p_px || 'px;border-radius:50%;border:4px solid #FFFFFF;background-color:' || coalesce(p->>'tint','#D9C9A3') || ';font-family:Inter,''Helvetica Neue'',Arial,sans-serif;font-size:' || round(p_px * .4) || 'px;line-height:1;font-weight:800;color:#1C1410;">' || public.gavelling_email_esc(upper(left(coalesce(p->>'name','?'),1))) || '</td></tr></table>' end
$f$;

create or replace function public.gv_mail_card(p jsonb) returns text language plpgsql stable set search_path to 'public' as $fn$
declare
  F constant text := 'font-family:Inter,''Helvetica Neue'',Helvetica,Arial,sans-serif;';
  T constant text := '<table role="presentation" cellpadding="0" cellspacing="0" border="0"';
  G constant text := 'https://gavelling.com/';
  INK constant text := '#1C1410'; SOFT constant text := '#544B3E'; FOREST constant text := '#1B3828';
  a jsonb := coalesce(p->'art', '{}'::jsonb); k text := coalesce(p->'art'->>'kind', '');
  v_top text := ''; v_art text := ''; v_words text := ''; v_after text := ''; v_sign text := ''; v_foot text; v_doc text;
  x jsonb; i int; v_al text := case when coalesce((p->>'center')::boolean, false) then 'center' else 'left' end; v_utm text; s text;
begin
  -- 1. The top: the conference's photo, or our logo.
  if coalesce(p->'photo'->>'url', '') ~* '^https://' then
    v_top := '<tr><td style="font-size:0;line-height:0;"><div style="max-height:230px;overflow:hidden;"><img src="' || gavelling_email_esc(p->'photo'->>'url') || '" width="600" alt="' || gavelling_email_esc(coalesce(p->'photo'->>'alt','')) || '" style="display:block;width:100%;max-width:600px;height:auto;border:0;" /></div></td></tr>';
  elsif k <> 'search' then
    v_top := '<tr><td align="' || case when k = '' then 'left' else 'center' end || '" class="g-p"' || case when p->>'wash' is not null then ' bgcolor="' || (p->>'wash') || '"' else '' end || ' style="padding:26px 40px 6px 40px;' || case when p->>'wash' is not null then 'background-color:' || (p->>'wash') || ';' else '' end || '"><img src="' || G || 'cv/gavelling-lockup.png" width="150" alt="Gavelling" style="display:inline-block;width:150px;height:auto;border:0;' || F || 'font-size:19px;font-weight:800;color:' || FOREST || ';" /></td></tr>';
  end if;

  -- 2. The centrepiece.
  if k = 'number' then
    v_art := '<div class="g-num" style="' || F || 'font-size:104px;line-height:.95;font-weight:800;letter-spacing:-.05em;color:' || FOREST || ';">' || gavelling_email_esc(a->>'value') || '</div>';
  elsif k = 'flag' then
    v_art := T || ' align="center" style="margin:0 auto;"><tr><td style="border-radius:50%;background-color:#FFFFFF;padding:6px;box-shadow:0 10px 26px -10px rgba(60,40,20,.5);"><img src="https://gavelling.com/email/flags/' || lower(regexp_replace(a->>'code','[^A-Za-z]','','g')) || '.png" width="116" height="116" alt="Flag of ' || gavelling_email_esc(a->>'name') || '" style="display:block;width:116px;height:116px;border-radius:50%;border:0;" /></td></tr></table>';
  elsif k = 'face' then
    v_art := T || ' align="center" style="margin:0 auto;"><tr><td valign="bottom">' || gv_mail_avatar(a, 124) || '</td>'
      || case when a->>'flag' is not null then '<td valign="bottom" style="padding-bottom:4px;"><img src="https://gavelling.com/email/flags/' || lower(regexp_replace(a->>'flag','[^A-Za-z]','','g')) || '.png" width="42" height="42" alt="' || gavelling_email_esc(coalesce(a->>'country','')) || '" style="display:block;width:42px;height:42px;border-radius:50%;border:4px solid #FFFFFF;margin-left:-34px;" /></td>' else '' end || '</tr></table>';
  elsif k = 'ticket' then
    v_art := T || ' width="100%" bgcolor="#FFFFFF" style="background-color:#FFFFFF;border-radius:22px;box-shadow:0 14px 30px -16px rgba(90,60,10,.55);"><tr>'
      || '<td style="padding:24px 10px 24px 26px;' || F || '"><div style="font-size:15px;line-height:1.35;font-weight:700;color:' || SOFT || ';">' || gavelling_email_esc(a->>'over') || '</div>'
      || '<div class="g-tk" style="font-size:78px;line-height:1.02;font-weight:800;letter-spacing:-.05em;color:' || INK || ';">' || gavelling_email_esc(a->>'value') || '</div>'
      || '<div style="font-size:15px;line-height:1.4;color:' || SOFT || ';">' || gavelling_email_esc(a->>'under') || '</div></td>'
      || '<td width="112" align="center" valign="middle" style="width:112px;border-left:3px dotted #D8C48A;padding:20px 14px;"><img src="' || G || 'cv/gavelling-mark.png" width="64" height="64" alt="" style="display:block;width:64px;height:64px;border:0;margin:0 auto;" /></td></tr></table>';
  elsif k = 'receipt' then
    v_art := T || ' width="300" align="center" bgcolor="#FFFFFF" style="width:300px;max-width:100%;margin:0 auto;background-color:#FFFFFF;border-radius:18px 18px 4px 4px;box-shadow:0 14px 30px -16px rgba(20,40,60,.5);"><tr><td align="center" style="padding:22px 24px 6px 24px;' || F || '">'
      || case when a->>'pic' is not null or a->>'name' is not null then T || ' align="center" style="margin:0 auto 10px auto;"><tr><td>' || gv_mail_avatar(a, 60) || '</td></tr></table>' else '' end
      || '<div style="font-size:15px;line-height:1.4;color:' || SOFT || ';">' || gavelling_email_esc(a->>'over') || '</div>'
      || '<div style="font-size:46px;line-height:1.15;font-weight:800;letter-spacing:-.04em;color:' || INK || ';">' || gavelling_email_esc(a->>'amount') || '</div></td></tr>'
      || '<tr><td style="padding:12px 24px 22px 24px;"><div style="border-top:3px dotted #D9D2C3;font-size:0;line-height:0;">&nbsp;</div>' || T || ' width="100%">';
    for x in select e from jsonb_array_elements(coalesce(a->'rows','[]'::jsonb)) e loop
      v_art := v_art || '<tr><td style="padding:10px 8px 0 0;' || F || 'font-size:14px;line-height:1.4;color:' || SOFT || ';">' || gavelling_email_esc(x->>'label') || '</td><td align="right" style="padding:10px 0 0 0;' || F || 'font-size:14px;line-height:1.4;font-weight:700;color:' || INK || ';">' || gavelling_email_esc(x->>'value') || '</td></tr>';
    end loop;
    v_art := v_art || '</table></td></tr></table>';
  elsif k = 'codes' then
      v_art := T || ' width="100%" bgcolor="#FFFFFF" style="background-color:#FFFFFF;border-radius:22px;box-shadow:0 14px 30px -16px rgba(20,40,60,.5);"><tr><td align="center" style="padding:24px 14px 26px 14px;' || F || '"><div style="font-size:15px;line-height:1.4;font-weight:700;color:' || SOFT || ';">' || gavelling_email_esc(coalesce(a->>'over','Session code for your delegates')) || '</div>'
        || '<div class="g-cd" style="font-size:58px;line-height:1.15;font-weight:800;letter-spacing:.06em;color:' || INK || ';">' || gavelling_email_esc(a->>'code') || '</div>'
        || '<div style="font-size:15px;line-height:1.4;font-weight:700;color:' || SOFT || ';padding-top:16px;">' || gavelling_email_esc(coalesce(a->>'under','Your chair password, only for you')) || '</div>'
        || '<div style="font-size:34px;line-height:1.2;font-weight:800;letter-spacing:.1em;color:' || FOREST || ';">' || gavelling_email_esc(a->>'password') || '</div></td></tr></table>';
  elsif k = 'board' then
    -- Two or three real numbers side by side: items [{value,label}], the first one in green.
    v_art := T || ' width="100%" bgcolor="#FFFFFF" style="background-color:#FFFFFF;border-radius:22px;box-shadow:0 14px 30px -16px rgba(60,40,20,.5);"><tr>'; i := 0;
    for x in select e from jsonb_array_elements(coalesce(a->'items','[]'::jsonb)) e limit 3 loop
      v_art := v_art || '<td width="33%" align="center" valign="top" style="width:33%;padding:22px 4px 22px 4px;' || case when i > 0 then 'border-left:3px dotted #D9D2C3;' else '' end || F || '"><div class="g-bd" style="font-size:52px;line-height:1.05;font-weight:800;letter-spacing:-.02em;color:' || case when i = 0 then FOREST else INK end || ';">' || gavelling_email_esc(x->>'value') || '</div><div style="font-size:15px;line-height:1.35;font-weight:700;color:' || SOFT || ';padding-top:3px;">' || gavelling_email_esc(x->>'label') || '</div></td>';
      i := i + 1;
    end loop;
    v_art := v_art || '</tr></table>';
  elsif k = 'code' then
    v_art := T || ' align="center" style="margin:0 auto;"><tr>';
    for i in 1..6 loop
      v_art := v_art || '<td style="padding:0 ' || case when i = 3 then '14px 0 4px' else '4px' end || ';"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="g-box" align="center" valign="middle" width="52" height="66" bgcolor="#FFFFFF" style="width:52px;height:66px;background-color:#FFFFFF;border-radius:14px;border:2px solid ' || case when i = 1 then FOREST else '#DDD2B8' end || ';' || F || 'font-size:30px;line-height:1;font-weight:800;color:' || FOREST || ';">' || case when i = 1 then '|' else '&nbsp;' end || '</td></tr></table></td>';
    end loop;
    v_art := v_art || '</tr></table>';
  elsif k in ('team', 'chair') then
    v_art := T || ' align="center" style="margin:0 auto;"><tr>';
    if k = 'chair' then
      v_art := v_art || '<td valign="middle"><img src="' || gavelling_email_esc(a->>'emblem') || '" width="124" height="124" alt="' || gavelling_email_esc(coalesce(a->>'name','')) || '" style="display:block;width:124px;height:124px;border-radius:50%;border:4px solid #FFFFFF;background-color:#FFFFFF;" /></td>';
    end if;
    for x in select e from jsonb_array_elements(coalesce(a->'people','[]'::jsonb)) e loop
      v_art := v_art || '<td valign="middle"><div style="margin-left:-14px;">' || gv_mail_avatar(x, 92) || '</div></td>';
    end loop;
    if coalesce((a->>'done')::boolean, false) then v_art := v_art || '</tr></table>'; else v_art := v_art || '<td valign="middle"><div style="margin-left:-14px;">' || T || '><tr><td align="center" valign="middle" width="92" height="92" bgcolor="#FFFFFF" style="width:92px;height:92px;border-radius:50%;border:3px dashed ' || FOREST || ';background-color:#FFFFFF;' || F || 'font-size:21px;line-height:1;font-weight:800;color:' || FOREST || ';">You?</td></tr></table></div></td></tr></table>'; end if;
  elsif k = 'leaf' then
    v_art := T || ' style="border-radius:20px;background-color:#FFFFFF;box-shadow:0 12px 28px -14px rgba(60,40,20,.55);"><tr><td align="center" bgcolor="#EED98A" style="background-color:#EED98A;border-radius:20px 20px 0 0;padding:9px 30px;' || F || 'font-size:16px;line-height:1.3;font-weight:800;color:' || INK || ';">' || gavelling_email_esc(a->>'month') || '</td></tr><tr><td align="center" style="padding:6px 30px 12px 30px;' || F || 'font-size:62px;line-height:1.1;font-weight:800;letter-spacing:-.05em;color:' || INK || ';">' || gavelling_email_esc(a->>'day') || '</td></tr></table>';
  elsif k = 'card' then
    v_art := T || ' width="100%" style="border:2px solid ' || INK || ';border-radius:22px;background-color:#FBF8F1;"><tr><td colspan="2" style="font-size:0;line-height:0;"><div style="max-height:180px;overflow:hidden;border-radius:20px 20px 0 0;"><img src="' || gavelling_email_esc(a->>'photo') || '" width="516" alt="" style="display:block;width:100%;height:auto;border:0;" /></div></td></tr>'
      || '<tr><td width="66" valign="middle" style="width:66px;padding:14px 0 16px 18px;"><img src="' || gavelling_email_esc(a->>'logo') || '" width="54" height="54" alt="" style="display:block;width:54px;height:54px;border-radius:50%;object-fit:contain;background-color:#FFFFFF;border:0;" /></td><td valign="middle" style="padding:14px 18px 16px 12px;' || F || '"><div style="font-size:19px;line-height:1.25;font-weight:800;color:' || INK || ';">' || gavelling_email_esc(a->>'name') || '</div><div style="font-size:15px;line-height:1.45;color:' || SOFT || ';">' || gavelling_email_esc(a->>'meta') || '</div></td></tr></table>';
  elsif k = 'search' then
    -- The homepage: its photo, then a search bar (a link, so it works with pictures off), then the conferences.
    s := gavelling_email_esc(a->>'link');
    v_art := '<a href="' || s || '" target="_blank" style="text-decoration:none;"><img src="' || gavelling_email_esc(a->>'url') || '" width="600" alt="' || gavelling_email_esc(coalesce(a->>'alt','')) || '" style="display:block;width:100%;max-width:600px;height:auto;border:0;' || F || 'font-size:30px;line-height:1.2;font-weight:800;color:#FFFFFF;" /></a>'
      || T || ' width="100%" bgcolor="#14160F" style="background-color:#14160F;"><tr><td class="g-s" style="padding:0 32px;">' || T || ' width="100%" bgcolor="#FFFFFF" style="background-color:#FFFFFF;border-radius:18px;"><tr>'
      || '<td align="left" style="padding:11px 8px 11px 20px;"><a href="' || s || '" target="_blank" style="display:block;text-decoration:none;color:' || INK || ';' || F || 'font-size:14px;line-height:1.35;font-weight:800;">Where<br><span style="font-size:16px;font-weight:500;color:' || SOFT || ';">Conference or city</span></a></td>'
      || '<td align="right" width="1" style="padding:8px 8px 8px 0;white-space:nowrap;">' || T || '><tr><td bgcolor="#EED98A" style="background-color:#EED98A;border-radius:13px;"><a href="' || s || '" target="_blank" style="display:block;padding:15px 22px;' || F || 'font-size:17px;line-height:20px;font-weight:800;color:' || INK || ';text-decoration:none;border-radius:13px;">Explore</a></td></tr></table></td></tr></table></td></tr>'
      || '<tr><td align="center" style="padding:22px 20px 6px 20px;' || F || 'font-size:20px;line-height:1.35;font-weight:800;color:#FFFFFF;">' || gavelling_email_esc(a->>'count') || '</td></tr>'
      || case when a->>'logos' is not null then '<tr><td style="padding:2px 0 16px 0;"><img src="' || gavelling_email_esc(a->>'logos') || '" width="600" alt="Logos of conferences on Gavelling" style="display:block;width:100%;max-width:600px;height:auto;border:0;" /></td></tr>' else '' end || '</table>';
  elsif k = 'picture' then
    v_art := '<img src="' || gavelling_email_esc(a->>'url') || '" width="600" alt="' || gavelling_email_esc(coalesce(a->>'alt','')) || '" style="display:block;width:100%;max-width:600px;height:auto;border:0;" />';
  end if;
  if v_art <> '' then
    v_art := '<tr><td' || case when k in ('picture','search') then '' else ' class="g-p"' end || case when p->>'wash' is not null and p->'photo' is null then ' bgcolor="' || (p->>'wash') || '"' else '' end
      || ' align="' || case when k in ('number','leaf') then 'left' else 'center' end || '" style="padding:' || case when k in ('picture','search') then '0;background-color:' || coalesce(p->>'wash','#FFFFFF') when p->>'wash' is not null and p->'photo' is null then '22px 40px 34px 40px;background-color:' || (p->>'wash') else '30px 40px 0 40px' end || ';">' || v_art || '</td></tr>';
  end if;

  -- 3. The words and the one button.
  v_words := '<tr><td class="g-p" align="' || v_al || '" style="padding:' || case when k in ('number') then '8' when v_art = '' and p->'photo' is null then '22' else '28' end || 'px 40px 0 40px;text-align:' || v_al || ';' || F || '">'
    || '<h1 class="g-h" style="margin:0;' || F || 'font-size:34px;line-height:1.12;font-weight:800;letter-spacing:-.03em;color:' || INK || ';">' || gavelling_email_esc(p->>'title') || '</h1>';
  for s in select e from jsonb_array_elements_text(coalesce(p->'text','[]'::jsonb)) e loop
    v_words := v_words || '<p style="margin:14px 0 0 0;font-size:17px;line-height:1.55;color:' || INK || ';">' || replace(gavelling_email_inline_v2(s), chr(10), '<br>') || '</p>';
  end loop;
  if jsonb_array_length(coalesce(p->'facts','[]'::jsonb)) > 0 then
    v_words := v_words || T || case when v_al = 'center' then ' align="center" style="margin:18px auto 0 auto;">' else ' style="margin:18px 0 0 0;">' end;
    for x in select e from jsonb_array_elements(p->'facts') e loop
      v_words := v_words || '<tr><td valign="top" align="left" style="padding:5px 22px 5px 0;' || F || 'font-size:16px;line-height:1.45;color:' || SOFT || ';white-space:nowrap;">' || gavelling_email_esc(x->>'label') || '</td><td valign="top" align="left" style="padding:5px 0;' || F || 'font-size:16px;line-height:1.45;font-weight:700;color:' || INK || ';">'
        || case when x->>'flag' is not null then '<img src="https://gavelling.com/email/flags/' || lower(regexp_replace(x->>'flag','[^A-Za-z]','','g')) || '.png" width="20" height="20" alt="" style="width:20px;height:20px;border-radius:50%;border:0;vertical-align:-4px;" />&nbsp; ' else '' end || gavelling_email_inline_v2(x->>'value') || '</td></tr>';
    end loop;
    v_words := v_words || '</table>';
  end if;
  v_words := v_words || '</td></tr>';
  if nullif(p->'cta'->>'url','') is not null then
    v_words := v_words || '<tr><td class="g-p" style="padding:26px 40px 0 40px;">' || T || ' width="100%"><tr><td align="center" bgcolor="' || FOREST || '" style="background-color:' || FOREST || ';border-radius:999px;"><a href="' || gavelling_email_esc(p->'cta'->>'url') || '" target="_blank" style="display:block;padding:18px 24px;' || F || 'font-size:18px;line-height:22px;font-weight:800;color:#EED98A;text-decoration:none;border-radius:999px;">' || gavelling_email_esc(p->'cta'->>'label') || '</a></td></tr></table>'
      || case when nullif(p->>'cta_note','') is not null then '<div style="' || F || 'font-size:14px;line-height:1.5;color:' || SOFT || ';padding-top:12px;text-align:center;">' || gavelling_email_inline_v2(p->>'cta_note') || '</div>' else '' end || '</td></tr>';
  end if;

  -- 4. Below the button: how it works, what is left, where next.
  for x in select e from jsonb_array_elements(coalesce(p->'after','[]'::jsonb)) e loop
    if x->>'kind' = 'line' then
      v_after := v_after || '<tr><td class="g-p" style="padding:34px 40px 0 40px;"><div style="border-top:1px solid #E8E0CF;font-size:0;line-height:0;">&nbsp;</div></td></tr>';
    elsif x->>'kind' = 'words' then
      v_after := v_after || '<tr><td class="g-p" style="padding:26px 40px 0 40px;' || F || '"><div style="font-size:19px;line-height:1.3;font-weight:800;letter-spacing:-.01em;color:' || INK || ';">' || gavelling_email_esc(x->>'title') || '</div>'
        || case when nullif(x->>'text','') is not null then '<div style="font-size:16px;line-height:1.55;color:' || INK || ';padding-top:5px;">' || replace(gavelling_email_inline_v2(x->>'text'), chr(10), '<br>') || '</div>' else '' end || '</td></tr>';
    elsif x->>'kind' = 'tool' then
      s := '<td class="g-c" valign="middle" width="236" style="width:236px;"><img src="' || gavelling_email_esc(x->>'pic') || '" width="236" alt="' || gavelling_email_esc(coalesce(x->>'alt','')) || '" style="display:block;width:100%;max-width:236px;height:auto;border:0;border-radius:18px;" class="g-i" /></td>';
      v_after := v_after || '<tr><td class="g-p" style="padding:30px 40px 0 40px;">' || T || ' width="100%"' || case when (x->>'flip')::boolean then ' dir="rtl"' else '' end || '><tr>' || replace(s, '<td class', '<td dir="ltr" class')
        || '<td class="g-c g-w" dir="ltr" valign="middle" style="padding:0 ' || case when (x->>'flip')::boolean then '24px 0 0' else '0 0 24px' end || ';' || F || '"><div style="font-size:20px;line-height:1.25;font-weight:800;letter-spacing:-.015em;color:' || INK || ';">' || gavelling_email_esc(x->>'title') || '</div><div style="font-size:16px;line-height:1.5;color:' || SOFT || ';padding-top:6px;">' || gavelling_email_inline_v2(x->>'text') || '</div>'
        || case when nullif(x->>'url','') is not null then '<div style="padding-top:8px;font-size:16px;line-height:1.5;"><a href="' || gavelling_email_esc(x->>'url') || '" target="_blank" style="color:' || FOREST || ';font-weight:700;text-decoration:underline;">' || gavelling_email_esc(x->>'label') || '</a></div>' else '' end || '</td></tr></table></td></tr>';
    elsif x->>'kind' = 'wide' then
      s := case when nullif(x->>'url','') is not null then '<a href="' || gavelling_email_esc(x->>'url') || '" target="_blank" style="' end;
      v_after := v_after || '<tr><td class="g-p" style="padding:34px 40px 0 40px;' || F || '">' || coalesce(s || 'text-decoration:none;">', '')
        || '<img src="' || gavelling_email_esc(x->>'pic') || '" width="520" alt="' || gavelling_email_esc(coalesce(x->>'alt','')) || '" style="display:block;width:100%;height:auto;border:0;border-radius:20px;" />' || case when s is not null then '</a>' else '' end
        || '<div style="font-size:22px;line-height:1.25;font-weight:800;letter-spacing:-.02em;color:' || INK || ';padding-top:16px;">' || gavelling_email_esc(x->>'title') || '</div><div style="font-size:16px;line-height:1.5;color:' || SOFT || ';padding-top:5px;">' || gavelling_email_inline_v2(x->>'text') || '</div>'
        || coalesce('<div style="padding-top:7px;font-size:16px;line-height:1.5;">' || s || 'color:' || FOREST || ';font-weight:700;text-decoration:underline;">' || gavelling_email_esc(x->>'label') || '</a></div>', '') || '</td></tr>';
    elsif x->>'kind' = 'confs' then
      -- items from email_next_conferences(): only conferences taking applications on Gavelling.
      v_after := v_after || '<tr><td class="g-p" style="padding:8px 40px 0 40px;">';
      for a in select e from jsonb_array_elements(coalesce(x->'items','[]'::jsonb)) e loop
        v_after := v_after || '<div style="padding-top:12px;">' || T || ' width="100%" style="border:2px solid #E8E0CF;border-radius:18px;"><tr><td width="64" valign="middle" style="width:64px;padding:13px 0 13px 14px;"><img src="' || gavelling_email_esc(a->>'pic') || '" width="60" height="60" alt="" style="display:block;width:60px;height:60px;border-radius:50%;object-fit:contain;background-color:#FFFFFF;border:0;" /></td>'
          || '<td valign="middle" style="padding:13px 8px 13px 14px;' || F || '"><a href="' || gavelling_email_esc(a->>'url') || '" target="_blank" style="font-size:17px;line-height:1.3;font-weight:800;color:' || INK || ';text-decoration:none;">' || gavelling_email_esc(a->>'title') || '</a><div style="font-size:15px;line-height:1.45;color:' || SOFT || ';padding-top:2px;">'
          || case when nullif(a->>'flag','') is not null then '<img src="https://gavelling.com/email/flags/' || lower(regexp_replace(a->>'flag','[^A-Za-z]','','g')) || '.png" width="16" height="16" alt="" style="width:16px;height:16px;border-radius:50%;border:0;vertical-align:-2px;" />&nbsp;' else '' end || gavelling_email_esc(a->>'place') || '<br>' || gavelling_email_esc(a->>'dates') || '</div></td>'
          || '<td valign="middle" align="right" width="1" style="padding:13px 14px 13px 0;">' || T || '><tr><td bgcolor="#EED98A" style="background-color:#EED98A;border-radius:12px;"><a href="' || gavelling_email_esc(a->>'url') || '" target="_blank" style="display:block;padding:11px 16px;' || F || 'font-size:15px;line-height:18px;font-weight:800;color:' || INK || ';text-decoration:none;border-radius:12px;">Apply</a></td></tr></table></td></tr></table></div>';
      end loop;
      v_after := v_after || '</td></tr>';
    elsif x->>'kind' = 'rows' then
      v_after := v_after || '<tr><td class="g-p" style="padding:12px 40px 0 40px;">' || T || ' width="100%">';
      for a in select e from jsonb_array_elements(coalesce(x->'items','[]'::jsonb)) e loop
        v_after := v_after || '<tr><td valign="top" style="padding:7px 16px 7px 0;' || F || 'font-size:17px;line-height:1.4;font-weight:700;color:' || INK || ';">' || gavelling_email_esc(a->>'label') || '</td><td valign="top" align="right" style="padding:7px 0;' || F || 'font-size:17px;line-height:1.4;color:' || SOFT || ';">' || gavelling_email_inline_v2(a->>'value') || '</td></tr>';
      end loop;
      v_after := v_after || '</table></td></tr>';
    elsif x->>'kind' = 'pair' then
      v_after := v_after || '<tr><td class="g-p" style="padding:30px 40px 0 40px;">' || T || ' width="100%"><tr>'; i := 0;
      for a in select e from jsonb_array_elements(coalesce(x->'items','[]'::jsonb)) e limit 2 loop
        v_after := v_after || '<td valign="top" width="50%" style="width:50%;padding:0 ' || case when i = 0 then '10px 0 0' else '0 0 10px' end || ';' || F || '"><img src="' || gavelling_email_esc(a->>'pic') || '" width="250" alt="' || gavelling_email_esc(coalesce(a->>'alt','')) || '" style="display:block;width:100%;height:auto;border:0;border-radius:16px;" /><div style="font-size:18px;line-height:1.3;font-weight:800;letter-spacing:-.01em;color:' || INK || ';padding-top:12px;">' || gavelling_email_esc(a->>'title') || '</div><div style="font-size:15.5px;line-height:1.5;color:' || SOFT || ';padding-top:4px;">' || gavelling_email_inline_v2(a->>'text') || '</div></td>';
        i := i + 1;
      end loop;
      v_after := v_after || '</tr></table></td></tr>';
    elsif x->>'kind' = 'list' then
      v_after := v_after || '<tr><td class="g-p" style="padding:16px 40px 0 40px;">' || T || ' width="100%">';
      for a in select e from jsonb_array_elements(coalesce(x->'items','[]'::jsonb)) e loop
        v_after := v_after || '<tr>' || case
            when coalesce(a->>'pic','') <> '' or a->>'flag' is not null then '<td width="58" valign="top" style="width:58px;padding:10px 0;"><img src="' || case when coalesce(a->>'pic','') <> '' then gavelling_email_esc(a->>'pic') else 'https://gavelling.com/email/flags/' || lower(regexp_replace(a->>'flag','[^A-Za-z]','','g')) || '.png' end || '" width="44" height="44" alt="" style="display:block;width:44px;height:44px;border:0;object-fit:contain;' || case when coalesce((a->>'square')::boolean,false) then '' else 'border-radius:50%;background-color:#FFFFFF;' end || '" /></td>'
            when a->>'big' is not null then '<td class="g-big" width="' || coalesce(x->>'col','54') || '" valign="top" style="width:' || coalesce(x->>'col','54') || 'px;padding:9px 0 10px 0;' || F || 'font-size:38px;line-height:1;font-weight:800;letter-spacing:-.05em;color:' || FOREST || ';">' || gavelling_email_esc(a->>'big') || '</td>'
            else '' end || '<td valign="middle" style="padding:10px 0;' || F || '"><div style="font-size:17px;line-height:1.35;font-weight:700;color:' || INK || ';">'
          || case when nullif(a->>'url','') is not null then '<a href="' || gavelling_email_esc(a->>'url') || '" target="_blank" style="color:' || FOREST || ';text-decoration:underline;">' || gavelling_email_esc(a->>'title') || '</a>' else gavelling_email_esc(a->>'title') end || '</div>'
          || case when nullif(a->>'text','') is not null then '<div style="font-size:15.5px;line-height:1.5;color:' || SOFT || ';padding-top:1px;">' || gavelling_email_inline_v2(a->>'text') || '</div>' else '' end || '</td></tr>';
      end loop;
      v_after := v_after || '</table></td></tr>';
    end if;
  end loop;

  -- 5. Who is writing.
  if p->'sign' is not null then
    s := p->'sign'->>'who';
    v_sign := '<tr><td class="g-p" style="padding:34px 40px 0 40px;">' || T || '><tr>'
      || case when p->'sign'->>'pic' is not null then '<td valign="bottom" width="96" style="width:96px;"><img src="' || gavelling_email_esc(p->'sign'->>'pic') || '" width="96" alt="Peter and Christian" style="display:block;width:96px;height:auto;border:0;" /></td>' when s in ('peter','founders') and public.email_design_on('site_pictures') then '<td><img src="' || G || case when public.email_design_on('site_pictures') then 'email/brand/face-peter-2026-12.jpg' else 'PeterPic.jpg' end || '" width="54" height="54" alt="Peter" style="display:block;width:54px;height:54px;border-radius:50%;border:0;" /></td>' else '' end
      || case when p->'sign'->>'pic' is null and s in ('christian','founders') and public.email_design_on('site_pictures') then '<td><img src="' || G || case when public.email_design_on('site_pictures') then 'email/brand/face-christian-2026-12.jpg' else 'Christian.jpg' end || '" width="54" height="54" alt="Christian" style="display:block;width:54px;height:54px;border-radius:50%;border:2px solid #FFFFFF;' || case when s = 'founders' then 'margin-left:-14px;' else '' end || '" /></td>' else '' end
      || '<td style="padding-left:' || case when p->'sign'->>'pic' is not null or public.email_design_on('site_pictures') then '14' else '0' end || 'px;' || F || 'font-size:16px;line-height:1.45;color:' || SOFT || ';"><strong style="color:' || INK || ';">' || case s when 'peter' then 'Peter' when 'christian' then 'Christian' else 'Peter and Christian' end || '</strong><br>' || gavelling_email_inline_v2(coalesce(p->'sign'->>'line', 'We made Gavelling. Reply and we will answer.')) || '</td></tr></table></td></tr>';
  end if;

  v_foot := '<tr><td class="g-p" align="left" style="padding:22px 40px 0 40px;' || F || 'font-size:13px;line-height:1.65;color:#6E6456;">' || gavelling_email_inline_v2(coalesce(p->>'reason',''));
  for x in select e from jsonb_array_elements(coalesce(p->'foot','[]'::jsonb)) e loop
    v_foot := v_foot || '<br><a href="' || gavelling_email_esc(x->>'url') || '" target="_blank" style="color:#6E6456;text-decoration:underline;">' || gavelling_email_esc(x->>'label') || '</a>';
  end loop;
  v_foot := v_foot || '<br><a href="' || gavelling_email_unsub_mark() || '" target="_blank" style="color:#6E6456;text-decoration:underline;">Stop these emails</a><br>Gavelling Ltd, Flat 33 Doughty Court, Prusom Street, London E1W 3RT</td></tr>';

  v_doc := '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>' || gavelling_email_esc(p->>'title') || '</title><style>body{margin:0;padding:0;-webkit-text-size-adjust:100%;}img{-ms-interpolation-mode:bicubic;}@media only screen and (max-width:620px){.g-o{padding:0 0 28px 0 !important;}.g-k{border-radius:0 !important;}.g-p{padding-left:22px !important;padding-right:22px !important;}.g-h{font-size:30px !important;}.g-num{font-size:92px !important;}.g-tk{font-size:62px !important;}.g-cd{font-size:46px !important;}.g-box{width:42px !important;height:56px !important;}.g-c{display:block !important;width:100% !important;}.g-i{max-width:100% !important;}.g-w{padding:14px 0 0 0 !important;}.g-s{padding-left:16px !important;padding-right:16px !important;}}</style></head>'
    || '<body style="margin:0;padding:0;background-color:#EFE9DB;"><div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">' || gavelling_email_esc(coalesce(p->>'preheader','')) || repeat('&#847;&zwnj;&nbsp;', 80) || '</div>'
    || T || ' width="100%" bgcolor="#EFE9DB" style="background-color:#EFE9DB;"><tr><td align="center" class="g-o" style="padding:28px 12px 40px 12px;">' || T || ' width="100%" style="width:100%;max-width:600px;"><tr><td>'
    || T || ' width="100%" class="g-k" bgcolor="#FFFFFF" style="background-color:#FFFFFF;border-radius:24px;overflow:hidden;">' || v_top || v_art || v_words || v_after || v_sign || '<tr><td style="height:36px;line-height:36px;font-size:0;">&nbsp;</td></tr></table></td></tr>' || v_foot || '</table></td></tr></table></body></html>';

  v_utm := nullif(regexp_replace(coalesce(p->>'utm',''), '[^a-z0-9_-]', '', 'g'), '');
  if v_utm is not null then
    v_doc := regexp_replace(v_doc, 'href="(https://gavelling\.com(?:/(?!unsubscribe|account/profile|auth|invites)[^"?#]*)?)"', 'href="\1?utm_source=email&amp;utm_medium=email&amp;utm_campaign=' || v_utm || '"', 'g');
  end if;
  return v_doc;
end $fn$;

revoke all on function public.gv_mail_avatar(jsonb, int), public.gv_mail_card(jsonb) from public, anon, authenticated;
