// Keys for voting from the chair device on a device ballot (owner, 3 Dec 2026: "If device
// voting is turned on, still have everyone needs to join however if someone can't vote it can
// still be done from chair device"). Read by src/components/voting/DeviceVotingPanel.tsx (the
// Voting drawer's gate and the ballot in progress). Kept in its own file so several changes can
// land without colliding in translations.ts; spread into each locale there. Every key must
// exist in all five locales.
//
// Copy rules (CLAUDE.md §8): buttons in sentence case, no em dashes, no full stop on a button.
// English only: every page of the site loads this file. es, fr, ar and pt are in translationsDeviceChairOther.ts (Vercel cost, 29 Dec 2026).
export const deviceChairTranslations = {
  en: {
    // A delegation with no phone: the Moderator votes for it on this screen.
    device_chair_vote_btn: 'Vote from this device',
    // Undo: the delegation votes on its own phone again.
    device_chair_undo: 'Use their phone',
    device_chair_heading: 'Voting from this device ({n})',
    device_chair_all: 'Everyone else is joined. You vote for {names} from this device.',
    device_chair_section: 'You vote for these delegations',
    device_chair_pick: 'Choose the vote for {name}',
    device_chair_change: 'Change',
    // Under a chair-voted flag in the ballot grid.
    device_chair_needs: 'Needs your vote',
    device_chair_by_chair: 'Votes from the chair device',
  },
};
