-- 077 APPLIED 22 Dec 2026 (migration crisis_077_lock_everywhere). A delegate with no character, or a dead, arrested or missing one,
-- is refused by the database everywhere they could write, not only when sending a directive ('crisis_character_locked').
create or replace function public._crisis_need_character(me public.crisis_members) returns void language plpgsql stable security definer set search_path to 'public' as $f$
begin
  if me.role = 'delegate' and (me.character_id is null or exists (select 1 from public.crisis_characters where id = me.character_id and status in ('dead','arrested','missing'))) then
    raise exception 'crisis_character_locked' using errcode = '42501';
  end if;
end $f$;
revoke all on function public._crisis_need_character(public.crisis_members) from public, anon, authenticated;
-- One line, `perform public._crisis_need_character(me);`, was added to: crisis_add_directive_note (not for staff), crisis_edit_note,
-- crisis_edit_directive, crisis_request_meeting, crisis_send_backroom_message, and to crisis_respond_coauthor and
-- crisis_respond_meeting when accepting (declining stays possible).
