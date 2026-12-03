// Keys for voting from the chair device on a device ballot (owner, 3 Dec 2026: "If device
// voting is turned on, still have everyone needs to join however if someone can't vote it can
// still be done from chair device"). Read by src/components/voting/DeviceVotingPanel.tsx (the
// Voting drawer's gate and the ballot in progress). Kept in its own file so several changes can
// land without colliding in translations.ts; spread into each locale there. Every key must
// exist in all five locales.
//
// Copy rules (CLAUDE.md §8): buttons in sentence case, no em dashes, no full stop on a button.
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
  es: {
    device_chair_vote_btn: 'Votar desde este dispositivo',
    device_chair_undo: 'Usar su teléfono',
    device_chair_heading: 'Votan desde este dispositivo ({n})',
    device_chair_all: 'Todos los demás se han unido. Usted vota por {names} desde este dispositivo.',
    device_chair_section: 'Usted vota por estas delegaciones',
    device_chair_pick: 'Elija el voto de {name}',
    device_chair_change: 'Cambiar',
    device_chair_needs: 'Falta su voto',
    device_chair_by_chair: 'Vota desde el dispositivo de la mesa',
  },
  fr: {
    device_chair_vote_btn: 'Voter depuis cet appareil',
    device_chair_undo: 'Utiliser son téléphone',
    device_chair_heading: 'Votent depuis cet appareil ({n})',
    device_chair_all: 'Tous les autres ont rejoint. Vous votez pour {names} depuis cet appareil.',
    device_chair_section: 'Vous votez pour ces délégations',
    device_chair_pick: 'Choisissez le vote de {name}',
    device_chair_change: 'Modifier',
    device_chair_needs: 'Votre vote est attendu',
    device_chair_by_chair: 'Vote depuis l’appareil de la présidence',
  },
  ar: {
    device_chair_vote_btn: 'التصويت من هذا الجهاز',
    device_chair_undo: 'استخدام هاتفهم',
    device_chair_heading: 'تصويت من هذا الجهاز ({n})',
    device_chair_all: 'انضم الجميع الآخرون. أنت تصوّت عن {names} من هذا الجهاز.',
    device_chair_section: 'أنت تصوّت عن هذه الوفود',
    device_chair_pick: 'اختر صوت {name}',
    device_chair_change: 'تغيير',
    device_chair_needs: 'بانتظار صوتك',
    device_chair_by_chair: 'يصوّت من جهاز الرئاسة',
  },
  // pt-BR: see .claude/pt-glossary.md.
  pt: {
    device_chair_vote_btn: 'Votar deste dispositivo',
    device_chair_undo: 'Usar o celular dela',
    device_chair_heading: 'Votam deste dispositivo ({n})',
    device_chair_all: 'Todos os outros entraram. Você vota por {names} deste dispositivo.',
    device_chair_section: 'Você vota por estas delegações',
    device_chair_pick: 'Escolha o voto de {name}',
    device_chair_change: 'Alterar',
    device_chair_needs: 'Falta o seu voto',
    device_chair_by_chair: 'Vota do dispositivo da mesa',
  },
};
