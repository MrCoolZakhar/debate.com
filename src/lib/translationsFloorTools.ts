// Keys for chair floor tools: offline roll call, caucus, auto-start, yield, commenter timer and notices (Oct 2026, the TY7ZZ3 / Asia WorldMUN fixes), kept in their own
// file so several changes can land without colliding in translations.ts. Spread into
// each locale there; every key must exist in all four locales.
// English only: every page of the site loads this file. es, fr, ar and pt are in translationsFloorToolsOther.ts (Vercel cost, 29 Dec 2026).
export const floorToolsTranslations = {
  en: {
    // Settings → Access → Speaker clock (autoStartSpeakerTimer)
    stg_speaker_clock: 'Speaker clock',
    stg_auto_start_label: 'Start clock on Next',
    stg_auto_start_note: 'When the next speaker is called, their clock starts at once. Below quorum it stays paused.',
    // Yield (GSL)
    speaker_ctl_yield: 'Yield',
    speaker_ctl_yield_title: 'Yield the remaining time to another delegation',
    speaker_ctl_yield_no_time: 'No time left to yield.',
    yield_title: 'Yield',
    yield_remaining: '{time} left to yield',
    yield_from: '{country} yields',
    yield_to_next: 'Next speaker',
    yield_to_next_hint: '{country} gets their time plus {time}',
    yield_to_next_none: 'Nobody is on the speakers list.',
    yield_to_other: 'Another delegation',
    yield_grant: 'Yield {time}',
    yield_start: 'Start',
    yield_pause: 'Pause',
    yield_done: 'Done',
    yield_to_label: 'Yielded by {country}',
    // History (for HistoryTab: a `yield` event)
    sb_hist_yield: 'yielded {time} to {to}',
    // Commenter floor clock (CommenterClock) and the caucus proposer (CaucusProposer)
    commenter_clock_label: 'Speaking time left: {time}',
    commenter_clock_paused: 'Paused',
    caucus_raised_by: 'Raised by',
    caucus_raised_by_aria: 'Raised by {name}',
    // Chair floor clean-up (25 Oct 2026): the Waiting Room count word and the below-quorum line
    waiting_room_word: 'in the waiting room',
    gsl_below_quorum_line: 'Below quorum: speakers cannot be added until {n} delegates are present.',
  },
};
