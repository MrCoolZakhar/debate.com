// Brazilian Portuguese (pt-BR) strings for the sessions UI. Code-split: loaded only when a visitor
// picks or has stored 'pt' (src/lib/loadLocale.ts). English (src/lib/translations.ts)
// is the static default and the fallback for any key missing here.
// Add every new key to the same place in en (translations.ts) and here, or to an
// area file translations<Area>.ts (all five locales), which is spread in below.
// Brazilian Portuguese (pt-BR), sessions only. The main dictionary lives in three files
// (translationsPtA/B/C.ts) so it can be translated in parallel; see .claude/pt-glossary.md.
// Any key still missing falls back to English in t() (LanguageContext).
import { advisorBoardOther as advisorBoardTranslations } from '../translationsAdvisorBoardOther';
import { advisorRoomOther as advisorRoomTranslations } from '../translationsAdvisorRoomOther';
import { advisorConfOther as advisorConfTranslations } from '../translationsAdvisorConfOther';
import { commentDockOther as commentDockTranslations } from '../translationsCommentDockOther';
import { docIntroOther as docIntroTranslations } from '../translationsDocIntroOther';
import { motionCardsOther as motionCardsTranslations } from '../translationsMotionCardsOther';
import { scoreAdjustOther as scoreAdjustTranslations } from '../translationsScoreAdjustOther';
import { placeholderOther as placeholderTranslations } from '../translationsPlaceholdersOther';
import { floorToolsOther as floorToolsTranslations } from '../translationsFloorToolsOther';
import { createJoinOther as createJoinTranslations } from '../translationsCreateJoinOther';
import { restartOther as restartTranslations } from '../translationsRestartOther';
import { deviceChairOther as deviceChairTranslations } from '../translationsDeviceChairOther';
import { sessionsVideoOther as sessionsVideoTranslations } from '../translationsSessionsVideoOther';
import { seatAdmissionOther as seatAdmissionTranslations } from '../translationsSeatAdmissionOther';
import { rollCallPickerOther as rollCallPickerTranslations } from '../translationsRollCallPickerOther';
import { chairConsoleOther as chairConsoleTranslations } from '../translationsChairConsoleOther';
import { tutorialOther as tutorialTranslations } from '../translationsTutorialOther';
import { broadcastsOther as broadcastsTranslations } from '../translationsBroadcastsOther';
import { floorNameOther as floorNameTranslations } from '../translationsFloorNameOther';
import { ptTranslationsA } from '../translationsPtA';
import { ptTranslationsB } from '../translationsPtB';
import { ptTranslationsC } from '../translationsPtC';
import type { LocaleStrings } from '../translations';

const pt: LocaleStrings = {
    ...advisorBoardTranslations.pt,
    ...advisorRoomTranslations.pt,
    ...advisorConfTranslations.pt,
    ...commentDockTranslations.pt,
    ...docIntroTranslations.pt,
    ...motionCardsTranslations.pt,
    ...scoreAdjustTranslations.pt,
    ...floorToolsTranslations.pt,
    ...createJoinTranslations.pt,
    ...restartTranslations.pt,
    ...deviceChairTranslations.pt,
    ...sessionsVideoTranslations.pt,
    ...seatAdmissionTranslations.pt,
    ...rollCallPickerTranslations.pt,
    ...chairConsoleTranslations.pt,
    ...tutorialTranslations.pt,
    ...broadcastsTranslations.pt,
    ...floorNameTranslations.pt,
    ...placeholderTranslations.pt,
    ...ptTranslationsA,
    ...ptTranslationsB,
    ...ptTranslationsC,
};

export default pt;
