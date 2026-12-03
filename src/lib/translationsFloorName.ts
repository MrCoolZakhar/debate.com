// Keys for renaming the main floor (the General Speakers' List), owner, 3 Dec 2026: "Add the
// option in motions to change the main floor's name from GSL to anything."
//
// Two parts:
//   1. The Settings -> Motions row (stg_floor_*).
//   2. `*_floor` twins of the sentences that name the floor inside them. Each has a `{floor}`
//      slot and is used ONLY once a chair has renamed the floor (src/lib/floorName.ts,
//      `floorTranslate`), so the default wording of the original keys stays as it is in every
//      locale. The strings that are the floor's name and nothing else (a tag, a column head,
//      a phase label) need no twin: the chair's name replaces them whole.
//
// Kept in its own file so changes do not collide in translations.ts; spread into every locale
// there and in src/lib/locales/*.ts. Every key exists in all five locales. Copy rules
// (CLAUDE.md section 8): no em dashes, no full stop on a caption.
export const floorNameTranslations = {
  en: {
    stg_floor_title: 'Main floor',
    stg_floor_hint: 'The name of the main speakers list, as delegates, chairs and the scoreboard show it. Press the name to change it.',
    sb_title_row_speeches_floor: '{gsl} {floor} · {caucus} caucus',
    sb_title_speeches_split_floor: '{gsl} in {floor} · {caucus} in caucus',
    sb_matrix_gsl_title_floor: 'Speeches in {floor}',
    delegate_tip_gsl_request_floor: 'Request to be added to {floor}. Raise your placard when the chair asks.',
    delegate_tip_gsl_not_spoken_floor: "You have not spoken in {floor} yet. This is the most visible way to establish your delegation's position.",
    delegate_tip_gsl_strategic_floor: 'Your {floor} speech should preview the clauses you want to see in the eventual {dr}, so use it strategically.',
    delegate_tip_synthesise_floor: 'Use your next {floor} speech to synthesise the debate and call for consensus behind the {dr} you support.',
    notif_gsl_requests_addition_floor: 'Requests to be added to {floor}',
  },
  es: {
    stg_floor_title: 'Debate principal',
    stg_floor_hint: 'El nombre de la lista principal de oradores, tal como lo ven las delegaciones, la mesa y el marcador. Pulsa el nombre para cambiarlo.',
    sb_title_row_speeches_floor: '{gsl} {floor} · {caucus} cáucus',
    sb_title_speeches_split_floor: '{gsl} en {floor} · {caucus} en cáucus',
    sb_matrix_gsl_title_floor: 'Discursos en {floor}',
    delegate_tip_gsl_request_floor: 'Solicita ser añadido a {floor}. Levanta tu pancarta cuando el director lo pida.',
    delegate_tip_gsl_not_spoken_floor: 'Aún no has hablado en {floor}. Esta es la forma más visible de establecer la posición de tu delegación.',
    delegate_tip_gsl_strategic_floor: 'Tu discurso en {floor} debe anticipar las cláusulas que quieres ver en {dr}: úsalo estratégicamente.',
    delegate_tip_synthesise_floor: 'Usa tu próximo discurso en {floor} para sintetizar el debate y llamar al consenso en torno a {dr}.',
    notif_gsl_requests_addition_floor: 'Solicita ser agregado a {floor}',
  },
  fr: {
    stg_floor_title: 'Débat principal',
    stg_floor_hint: 'Le nom de la liste principale des orateurs, tel que le voient les délégations, la présidence et le tableau des scores. Appuyez sur le nom pour le changer.',
    sb_title_row_speeches_floor: '{gsl} {floor} · {caucus} caucus',
    sb_title_speeches_split_floor: '{gsl} dans {floor} · {caucus} en caucus',
    sb_matrix_gsl_title_floor: 'Discours dans {floor}',
    delegate_tip_gsl_request_floor: 'Demandez à être ajouté à {floor}. Levez votre pancarte quand le président le demande.',
    delegate_tip_gsl_not_spoken_floor: "Vous n'avez pas encore pris la parole dans {floor}. C'est la façon la plus visible d'établir la position de votre délégation.",
    delegate_tip_gsl_strategic_floor: 'Votre discours dans {floor} doit préfigurer les clauses que vous voulez voir dans {dr} : utilisez-le stratégiquement.',
    delegate_tip_synthesise_floor: 'Utilisez votre prochain discours dans {floor} pour synthétiser le débat et appeler au consensus autour de {dr}.',
    notif_gsl_requests_addition_floor: 'Demande à être ajouté à {floor}',
  },
  ar: {
    stg_floor_title: 'النقاش الرئيسي',
    stg_floor_hint: 'اسم قائمة المتحدثين الرئيسية كما يظهر للمندوبين والرئاسة ولوحة النتائج. اضغط على الاسم لتغييره.',
    sb_title_row_speeches_floor: '{gsl} {floor} · {caucus} كوكس',
    sb_title_speeches_split_floor: '{gsl} في {floor} · {caucus} في الكوكس',
    sb_matrix_gsl_title_floor: 'مداخلات في {floor}',
    delegate_tip_gsl_request_floor: 'اطلب إضافتك إلى {floor}. ارفع لوحتك عندما يسأل الرئيس.',
    delegate_tip_gsl_not_spoken_floor: 'لم تتحدث في {floor} بعد، وهي أوضح وسيلة لترسيخ موقف وفدك.',
    delegate_tip_gsl_strategic_floor: 'يجب أن يستعرض خطابك في {floor} البنود التي تريد رؤيتها في {dr}، فاستخدمه بشكل استراتيجي.',
    delegate_tip_synthesise_floor: 'استخدم خطابك التالي في {floor} لتلخيص النقاش والدعوة إلى التوافق حول {dr}.',
    notif_gsl_requests_addition_floor: 'يطلب إضافته إلى {floor}',
  },
  pt: {
    stg_floor_title: 'Debate principal',
    stg_floor_hint: 'O nome da lista principal de oradores, como as delegações, a Mesa e o placar o mostram. Clique no nome para alterá-lo.',
    sb_title_row_speeches_floor: '{gsl} em {floor} · {caucus} em debate',
    sb_title_speeches_split_floor: '{gsl} em {floor} · {caucus} em debate',
    sb_matrix_gsl_title_floor: 'Discursos em {floor}',
    delegate_tip_gsl_request_floor: 'Peça para entrar em {floor}. Levante a placa quando a Mesa pedir.',
    delegate_tip_gsl_not_spoken_floor: 'Sua delegação ainda não falou em {floor}. Essa é a forma mais visível de firmar a sua posição.',
    delegate_tip_gsl_strategic_floor: 'Seu discurso em {floor} deve antecipar as cláusulas que você quer ver no documento final ({dr}), então use-o com estratégia.',
    delegate_tip_synthesise_floor: 'Use seu próximo discurso em {floor} para sintetizar o debate e pedir consenso em torno do documento que você apoia ({dr}).',
    notif_gsl_requests_addition_floor: 'Pede para entrar em {floor}',
  },
};
