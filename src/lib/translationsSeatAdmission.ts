// Keys for "every join waits for the chair" (owner, 17 Oct 2026: "this should be everytime
// they try to join"). With "Join without approval" blocked, a phone taking a seat that roll
// call already marked Present still waits in the Waiting Room for the chair's Approve
// (src/lib/seatAdmission.ts). Read by the delegate page's Waiting Room. Spread into each
// locale in translations.ts; every key must exist in all five.
// delegate_not_in_room_*: the seat let this phone in but the room has no row for its
// delegation yet, so the status controls make way for this panel until the chair adds it.
// English only: every page of the site loads this file. es, fr, ar and pt are in translationsSeatAdmissionOther.ts (Vercel cost, 29 Dec 2026).
export const seatAdmissionTranslations = {
  en: {
    delegate_admit_present_desc: 'The chair lets each phone in. Ask to join and wait for them to approve',
    delegate_admit_ask: 'Ask to join',
    delegate_admit_failed: 'Your request did not send. Check your connection and try again',
    delegate_not_in_room_title: 'Not in the Room Yet',
    delegate_not_in_room_body: 'The chair needs to add your delegation to the room. You will be let in as soon as they do',
    // The delegate phone (23 Oct 2026): wait units, Leave, the locked and observer absent
    // lines, and the moderated caucus queue sheet.
    delegate_wait_min: '{n} min',
    delegate_wait_sec: '{n} s',
    delegate_leave_label: 'Leave session',
    delegate_absent_locked_desc: 'Your chair marks attendance in this committee. Ask them to mark you Present',
    delegate_absent_desc_observer: 'Mark yourself Present to take part',
    delegate_caucus_queue_title: 'Caucus Speakers',
    // A Room Order Tour de Table's numbered turn (not a delegation), in the caucus queue.
    delegate_room_order_speaker: 'Speaker {n}',
    delegate_waiting_room_title: 'Waiting Room',
  },
};
