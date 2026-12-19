# Glossary: eight new Sessions languages (zh, ru, ko, ja, de, cs, sk, tr)

Written on 19 Dec 2026 for the night run that adds these eight languages. This file is the authority for every agent
that translates them. Read it in full, along with `.claude/pt-glossary.md` (the house rules carried over) and
CLAUDE.md §8. Where this file and your own instinct disagree, follow this file.

Scope is **Sessions only**, as for every locale: the chair, delegate, voting, advisor, join, create/sessions and
/sessions pages. The conference layer stays in English.

---

## 0. Rules for every language

- **Translate the whole interface.** Procedure words are translated too, using the terms below; the term
  "Tour de Table" is the only exception and may stay as it is where marked. Nothing is left in English except
  Gavelling, product names, the placeholders, and the codes WP and DR where the English value uses them.
- **Placeholders `{x}`** are copied exactly: the same names, each one once, placed where the language's word
  order wants them. `t()` replaces only the first occurrence of each.
- **No plural engine.** Russian, Czech, Slovak and Turkish forms depend on the number, so write sentences whose
  wording does not change with it ("Řečníků: {n}", "Ораторов: {n}", "{n} konuşmacı"). Where the English value has
  `_one` / `_many` keys, translate each key as its own form. The legacy `{s}` suffix keys are handled as in
  pt-glossary.md: drop `{s}` and write wording that does not depend on the number.
- **Renameable names** (`{doc}`, `{wp}`, `{dr}`, `{wps}`, `{drs}`, `{mod}`, `{unmod}`, `{floor}` and the rest) are
  inserted as they are. Build sentences in which the slot reads correctly whatever the chair has typed. For
  languages with grammatical case (ru, cs, sk, de, tr), put the slot where the nominative fits, for example as a
  label followed by a colon.
- **No em dashes or en dashes** in prose. Use a comma, a colon or a new sentence. A range dash between numbers
  stays as the English value has it.
- **Casing follows the English value.** An English value in ALL CAPS stays in capitals in the alphabetic
  languages; in zh, ja and ko simply write it normally. A Title Case English title becomes the language's own
  title convention: German nouns are always capitalised anyway; Czech, Slovak, Russian and Turkish capitalise only
  the first word and the names of MUN things. Buttons are never closed with a full stop.
- **Keep it short.** Labels sit in tight slots (tabs, chips, buttons 1 to 3 words). If a literal translation is
  much longer than the English value, choose the shorter natural word. German compound nouns are fine, but never
  write a sentence where English has a label.
- **The "…" character** stays exactly where the English value has it.
- **Names of UN bodies and countries** are not in the dictionary (countries come from `Intl.DisplayNames`).
  Do not invent them in strings.
- **Brand words:** Gavelling stays Gavelling. "Moderator" and "Commenter" are Gavelling's two chair roles; they
  are translated with the words given below for each language, consistently everywhere.

---

## 1. Chinese, Simplified (`zh`, html lang `zh-CN`, Intl `zh-CN`)

**Source:** Peter's own rulebook `MUN_ROP_Chinese_Simplified.docx` (19 Dec 2026, general reference for Chinese
MUN). Its terms win. Where the rulebook does not name a thing, the terms below come from the UN Chinese terminology
and are marked *not in rulebook*.

**Register:** address the reader with 你 (as es uses tú), but write most interface text without a pronoun at all.
Buttons are short verbs or verb phrases: 保存, 取消, 开始投票, 加入会议. Use full-width punctuation in Chinese
text (，。：；？！“”（）) and half-width punctuation around numbers and placeholders. Put no spaces between Chinese
characters; a space next to a placeholder or a Latin word is optional, so follow what reads cleanly. Times are
written as "90 秒" or "1 分 30 秒".

| English | 中文 |
|---|---|
| Chair / Dais | 主席 / 主席团 |
| Moderator (gavel holder) | 主持主席 *(Gavelling role)* |
| Commenter | 点评主席 *(Gavelling role)* |
| Delegate / Delegation | 代表 / 代表团 |
| Committee / Topic / Agenda | 委员会 / 议题 / 议程 |
| Session (the live room) | 会议 |
| Session code / Chair password | 会议代码 / 主席密码 |
| Roll Call / Quorum | 点名 / 法定人数 |
| Present / Present and Voting / Absent | 出席 / 出席并投票 / 缺席 |
| Observer | 观察员 *(not in rulebook)* |
| General Speakers' List (GSL) | 主发言名单 |
| Speakers' List / Queue | 发言名单 |
| Speaking Time / Total Time / Time Remaining | 发言时间 / 总时长 / 剩余时间 |
| Yield (to the chair / a delegate / questions) | 让渡（给主席 / 另一位代表 / 问题） |
| Moderated Caucus | 有主持核心磋商 |
| Unmoderated Caucus | 自由磋商 |
| Consultation of the Whole | 全体磋商 *(not in rulebook)* |
| Tour de Table | 轮流发言 *(not in rulebook)* |
| Extend the caucus | 延长磋商 |
| Set the speaking time | 更改发言时间 |
| Motion / Second | 动议 / 附议 |
| Point | 问题 |
| Point of Order | 程序性问题 |
| Point of Personal Privilege | 个人特权问题 |
| Point of Parliamentary Inquiry | 咨询性问题 |
| Point of Information (POI) | 信息性问题 |
| Right of Reply | 答辩权 |
| Suspend the meeting / debate | 暂停会议 |
| Adjourn / End the session | 休会 / 结束会议 |
| Start session / Begin session | 开始会议 |
| Close debate and move to voting | 结束辩论并进入表决 |
| Introduce a draft resolution | 介绍决议草案 |
| Working Paper / Draft Resolution | 工作文件 / 决议草案 |
| Amendment (friendly / unfriendly) | 修正案（友好 / 非友好） |
| Sponsor / Signatory | 起草国 / 附议国 |
| Position Paper | 立场文件 |
| For / Against / Abstain / Pass | 赞成 / 反对 / 弃权 / 跳过 |
| For with rights / Against with rights | 赞成并申请答辩 / 反对并申请答辩 *(not in rulebook)* |
| Roll-call vote | 唱名表决 |
| Simple majority / Two-thirds majority | 简单多数 / 三分之二多数 |
| Passed / Failed | 通过 / 未通过 |
| Veto / P5 | 否决 / 五常 |
| Crisis / Directive | 危机 / 指令 |
| Scoreboard / Points | 积分榜 / 积分 |
| Chat / Everyone | 聊天 / 所有人 |
| Gavel | 议事槌 |

---

## 2. Russian (`ru`, html lang `ru`, Intl `ru-RU`)

**Source:** the rules of procedure of the Belarusian State University Model UN
(evolutio.info, `procedure_2013_rus.pdf`). For the caucus names, the rulebook's long forms
("Неформальные дебаты с председательствованием / без председательствования") are too long for the interface. The
short forms below are what Russian-language MUN circuits (MGIMO and others) actually use, and the long forms are
the source behind them.

**Register:** address the reader as вы, lowercase. Buttons are infinitives (Сохранить, Начать голосование). Use
«ёлочки» quotes around quoted names in prose. Choose wording that is neutral in gender ("Делегация отмечена как
присутствующая", not "Вы отметились").

| English | Русский |
|---|---|
| Chair / Dais | Председатель / Президиум |
| Moderator / Commenter | Ведущий председатель / Комментирующий председатель |
| Delegate / Delegation | Делегат / Делегация |
| Committee / Topic / Agenda | Комитет / Тема / Повестка |
| Session code / Chair password | Код заседания / Пароль председателя |
| Roll Call / Quorum | Перекличка / Кворум |
| Present / Present and Voting / Absent | Присутствует / Присутствует и голосует / Отсутствует |
| Observer | Наблюдатель |
| General Speakers' List | Список ораторов |
| Speaking time / Total time / Time left | Время выступления / Общее время / Осталось |
| Yield | Передать время (Председателю / делегату / на вопросы) |
| Moderated Caucus | Модерируемые дебаты |
| Unmoderated Caucus | Немодерируемые дебаты |
| Consultation of the Whole | Консультации всего комитета |
| Tour de Table | Тур-де-табль |
| Motion / Second | Предложение / Поддержать |
| Point of Order | Вопрос по порядку ведения заседания |
| Point of Personal Privilege | Вопрос личной привилегии |
| Point of Parliamentary Inquiry | Запрос о правилах процедуры |
| Point of Information | Вопрос к оратору |
| Right of Reply | Право на ответ |
| Suspend / Adjourn / Close debate | Приостановить заседание / Закрыть заседание / Прекратить прения |
| Working Paper / Draft Resolution | Рабочий документ / Проект резолюции |
| Amendment (friendly / unfriendly) | Поправка (дружественная / недружественная) |
| Sponsor / Signatory | Автор / Подписавшая сторона |
| Position Paper | Позиционный документ |
| For / Against / Abstain / Pass | За / Против / Воздержаться / Пропустить |
| Passed / Failed | Принято / Не принято |
| Veto | Вето |
| Scoreboard / Chat / Gavel | Таблица баллов / Чат / Молоток |

**Font:** Cyrillic needs Inter's `cyrillic` subset, loaded without preloading (see the brief).

---

## 3. Korean (`ko`, html lang `ko`, Intl `ko-KR`)

**Source:** the KIC MUN Korean rules of procedure (kicmun.org, `gc13_rules_of_procedure_korean_ver.pdf`), which
supplies 발언자 명부, 중재토론 and 명패. Where it does not cover a term, the choice below is standard Korean MUN
usage.

**Register:** messages use the polite 해요체 ("저장했어요", "잠시 후 다시 시도해 주세요"). Buttons are short nouns
or noun phrases (저장, 취소, 투표 시작, 회의 참가). Never use the honorific 합쇼체 in buttons.

| English | 한국어 |
|---|---|
| Chair / Dais | 의장 / 의장단 |
| Moderator / Commenter | 진행 의장 / 논평 의장 |
| Delegate / Delegation | 대표 / 대표단 |
| Committee / Topic / Agenda | 위원회 / 의제 / 안건 |
| Session code / Chair password | 회의 코드 / 의장 비밀번호 |
| Roll Call / Quorum | 출석 확인 / 정족수 |
| Present / Present and Voting / Absent | 출석 / 출석 및 투표 / 결석 |
| Observer | 옵서버 |
| General Speakers' List | 발언자 명부 |
| Speaking time / Total / Remaining | 발언 시간 / 전체 시간 / 남은 시간 |
| Yield | 양도 (의장 / 다른 대표 / 질의에) |
| Moderated / Unmoderated Caucus | 중재토론 / 비중재토론 |
| Consultation of the Whole | 전체 협의 |
| Tour de Table | 순회 발언 |
| Motion / Second | 동의 / 재청 |
| Point of Order | 의사진행 발언 |
| Point of Personal Privilege | 신상 발언 |
| Point of Parliamentary Inquiry | 의사진행 질의 |
| Point of Information | 정보 질의 |
| Right of Reply | 반론권 |
| Suspend / Adjourn / Close debate | 회의 정회 / 회의 종료 / 토론 종결 |
| Working Paper / Draft Resolution | 워킹페이퍼 / 결의안 초안 |
| Amendment (friendly / unfriendly) | 수정안 (우호적 / 비우호적) |
| Sponsor / Signatory | 제안국 / 서명국 |
| Position Paper | 입장문 |
| For / Against / Abstain / Pass | 찬성 / 반대 / 기권 / 패스 |
| Passed / Failed | 통과 / 부결 |
| Placard | 명패 |
| Veto | 거부권 |
| Scoreboard / Chat / Gavel | 점수판 / 채팅 / 의사봉 |

---

## 4. Japanese (`ja`, html lang `ja`, Intl `ja-JP`)

**Source:** the AJEMUN official rulebook (2025, zenmoken.com). Japanese MUN writes procedure words in katakana,
and this glossary follows it. Two habits of the circuit are kept: a delegate is called **大使** and the dais is
called **フロント**.

**Register:** messages use です / ます. Buttons are short and plain (保存, キャンセル, 投票を開始, 参加する).
Use Japanese punctuation (、。「」) in sentences.

| English | 日本語 |
|---|---|
| Chair / Dais | 議長 / フロント |
| Moderator / Commenter | 進行議長 / コメント議長 |
| Delegate / Delegation | 大使 / 代表団 |
| Committee / Topic / Agenda | 委員会 / 議題 / アジェンダ |
| Session code / Chair password | 会議コード / 議長パスワード |
| Roll Call / Quorum | 点呼 / 定足数 |
| Present / Present and Voting / Absent | 出席 / 出席・投票 / 欠席 |
| Observer | オブザーバー |
| General Speakers' List | スピーカーズリスト |
| Speaking time / Total / Remaining | スピーチ時間 / 合計時間 / 残り時間 |
| Yield | 時間を譲る（議長 / 他の大使 / 質問へ） |
| Moderated / Unmoderated Caucus | モデレートコーカス / アンモデレートコーカス |
| Consultation of the Whole | 全体協議 |
| Tour de Table | ツール・ド・ターブル |
| Motion / Second | 動議 / 賛同 |
| Point of Order | 議事進行上の指摘 |
| Point of Personal Privilege | 個人的特権に関する申し出 |
| Point of Parliamentary Inquiry | 議事手続きに関する質問 |
| Point of Information | 質疑 |
| Right of Reply | 答弁権 |
| Suspend / Adjourn / Close debate | 会議の休止 / 閉会 / 討議終結 |
| Working Paper / Draft Resolution | ワーキングペーパー / 決議案 |
| Amendment (friendly / unfriendly) | 修正案（友好的 / 非友好的） |
| Sponsor / Signatory | スポンサー / シグナトリー |
| Position Paper | ポジションペーパー |
| For / Against / Abstain / Pass | 賛成 / 反対 / 棄権 / パス |
| Passed / Failed | 可決 / 否決 |
| Veto | 拒否権 |
| Scoreboard / Chat / Gavel | スコアボード / チャット / ガベル |

---

## 5. German (`de`, html lang `de`, Intl `de-DE`)

**Source:** German-language MUN practice (MUN Regio Basel and DGVN material) and the German parliamentary terms
those circuits borrow (Antrag zur Geschäftsordnung, Zwischenfrage). No single German rulebook was found, so a
reviewer from a German conference (MUN-SH, MUNBW) should check the result.

**Register:** address the reader as du, as most student-facing German apps do (Airbnb DE also uses du). Buttons
are infinitives (Speichern, Abstimmung starten). Gender: write neutrally (Delegation, Vorsitz) rather than
"Delegierte/r".

| English | Deutsch |
|---|---|
| Chair / Dais | Vorsitz / Vorsitz |
| Moderator / Commenter | Sitzungsleitung / Kommentierender Vorsitz |
| Delegate / Delegation | Delegierte / Delegation |
| Committee / Topic / Agenda | Gremium / Thema / Tagesordnung |
| Session code / Chair password | Sitzungscode / Vorsitzpasswort |
| Roll Call / Quorum | Anwesenheitsfeststellung / Beschlussfähigkeit |
| Present / Present and Voting / Absent | Anwesend / Anwesend und abstimmend / Abwesend |
| Observer | Beobachter |
| General Speakers' List | Rednerliste |
| Speaking time / Total / Remaining | Redezeit / Gesamtzeit / Restzeit |
| Yield | Redezeit abgeben (an den Vorsitz / eine Delegation / für Fragen) |
| Moderated / Unmoderated Caucus | Moderierte Debatte / Unmoderierte Debatte |
| Consultation of the Whole | Offene Beratung |
| Tour de Table | Tour de Table |
| Motion / Second | Antrag / Unterstützen |
| Point of Order | Antrag zur Geschäftsordnung |
| Point of Personal Privilege | Persönliches Anliegen |
| Point of Parliamentary Inquiry | Frage zur Geschäftsordnung |
| Point of Information | Zwischenfrage |
| Right of Reply | Recht auf Erwiderung |
| Suspend / Adjourn / Close debate | Sitzung unterbrechen / Sitzung beenden / Debatte schließen |
| Working Paper / Draft Resolution | Arbeitspapier / Resolutionsentwurf |
| Amendment (friendly / unfriendly) | Änderungsantrag (freundlich / unfreundlich) |
| Sponsor / Signatory | Einreicher / Unterzeichner |
| Position Paper | Positionspapier |
| For / Against / Abstain / Pass | Dafür / Dagegen / Enthaltung / Aussetzen |
| Passed / Failed | Angenommen / Abgelehnt |
| Veto | Veto |
| Scoreboard / Chat / Gavel | Punktetabelle / Chat / Hammer |

---

## 6. Czech (`cs`, html lang `cs`, Intl `cs-CZ`), a FULL translation

**Source:** the AMO Pražský studentský summit rules (amo.cz, `OSN_HRC.pdf`), which supply pořadník řečníků,
kuloární jednání, prezence, přítomen, kvórum, návrh rezoluce and pozměňovací návrh. Everything else follows
standard Czech parliamentary language. Peter asked for a full translation: every procedure word is Czech.

**Register:** address the reader with vykání, lowercase vy ("Zadejte kód"). Buttons are infinitives (Uložit,
Zahájit hlasování). Use „české uvozovky“ for quotes in prose.

| English | Čeština |
|---|---|
| Chair / Dais | Předsedající / Předsednictvo |
| Moderator / Commenter | Řídící předsedající / Komentující předsedající |
| Delegate / Delegation | Delegát / Delegace |
| Committee / Topic / Agenda | Výbor / Téma / Program |
| Session code / Chair password | Kód zasedání / Heslo předsedajícího |
| Roll Call / Quorum | Prezence / Kvórum |
| Present / Present and Voting / Absent | Přítomen / Přítomen a hlasuje / Nepřítomen |
| Observer | Pozorovatel |
| General Speakers' List | Pořadník řečníků |
| Speaking time / Total / Remaining | Řečnický čas / Celkový čas / Zbývá |
| Yield | Postoupit čas (předsedajícímu / delegátovi / na dotazy) |
| Moderated Caucus | Moderovaná debata |
| Unmoderated Caucus | Kuloární jednání |
| Consultation of the Whole | Společná porada |
| Tour de Table | Kolo řečníků |
| Motion / Second | Procedurální návrh / Podpořit |
| Point of Order | Námitka k jednacímu řádu |
| Point of Personal Privilege | Osobní žádost |
| Point of Parliamentary Inquiry | Dotaz k jednacímu řádu |
| Point of Information | Dotaz na řečníka |
| Right of Reply | Právo na odpověď |
| Suspend / Adjourn / Close debate | Přerušit zasedání / Ukončit zasedání / Ukončit rozpravu |
| Working Paper / Draft Resolution | Pracovní dokument / Návrh rezoluce |
| Amendment (friendly / unfriendly) | Pozměňovací návrh (přátelský / nepřátelský) |
| Sponsor / Signatory | Předkladatel / Signatář |
| Position Paper | Poziční dokument |
| For / Against / Abstain / Pass | Pro / Proti / Zdržet se / Vynechat |
| Passed / Failed | Přijato / Nepřijato |
| Veto | Veto |
| Scoreboard / Chat / Gavel | Tabulka bodů / Chat / Kladívko |

---

## 7. Slovak (`sk`, html lang `sk`, Intl `sk-SK`)

**Source:** no Slovak rulebook was found. The terms are built from the Czech AMO terms and Slovak parliamentary
usage (rokovací poriadok). Peter reviews this language himself.

**Register:** address the reader with vykanie, lowercase vy. Buttons are infinitives (Uložiť, Spustiť
hlasovanie). Use „slovenské úvodzovky“ in prose.

| English | Slovenčina |
|---|---|
| Chair / Dais | Predsedajúci / Predsedníctvo |
| Moderator / Commenter | Vedúci predsedajúci / Komentujúci predsedajúci |
| Delegate / Delegation | Delegát / Delegácia |
| Committee / Topic / Agenda | Výbor / Téma / Program |
| Session code / Chair password | Kód zasadnutia / Heslo predsedajúceho |
| Roll Call / Quorum | Prezencia / Kvórum |
| Present / Present and Voting / Absent | Prítomný / Prítomný a hlasuje / Neprítomný |
| Observer | Pozorovateľ |
| General Speakers' List | Poradovník rečníkov |
| Speaking time / Total / Remaining | Rečnícky čas / Celkový čas / Zostáva |
| Yield | Postúpiť čas (predsedajúcemu / delegátovi / na otázky) |
| Moderated Caucus | Moderovaná debata |
| Unmoderated Caucus | Kuloárne rokovanie |
| Consultation of the Whole | Spoločná porada |
| Tour de Table | Kolo rečníkov |
| Motion / Second | Procedurálny návrh / Podporiť |
| Point of Order | Námietka k rokovaciemu poriadku |
| Point of Personal Privilege | Osobná žiadosť |
| Point of Parliamentary Inquiry | Otázka k rokovaciemu poriadku |
| Point of Information | Otázka na rečníka |
| Right of Reply | Právo na odpoveď |
| Suspend / Adjourn / Close debate | Prerušiť zasadnutie / Ukončiť zasadnutie / Ukončiť rozpravu |
| Working Paper / Draft Resolution | Pracovný dokument / Návrh rezolúcie |
| Amendment (friendly / unfriendly) | Pozmeňujúci návrh (priateľský / nepriateľský) |
| Sponsor / Signatory | Predkladateľ / Signatár |
| Position Paper | Pozičný dokument |
| For / Against / Abstain / Pass | Za / Proti / Zdržať sa / Vynechať |
| Passed / Failed | Prijaté / Neprijaté |
| Veto | Veto |
| Scoreboard / Chat / Gavel | Tabuľka bodov / Chat / Kladivko |

---

## 8. Turkish (`tr`, html lang `tr`, Intl `tr-TR`)

**Source:** there is no full Turkish rulebook. The terms combine the MUN Turkey glossary (munturkey.com: Konuşmacı
listesi, Kişisel ayrıcalık, Sözü devretmek, Çekimser) and Aydın University's usage (önerge, moderasyonlu). Where the
two sources disagree, the clearer word was chosen. A reviewer from İTÜ, Bilkent or Anadolu MUN should settle the
open choices.

**Register:** address the reader with siz ("Kodu girin"). Buttons use the bare imperative, as Turkish interfaces
do (Kaydet, Oylamayı başlat, Katıl). **Dotted İ:** never uppercase Turkish text by hand. CSS `uppercase` is
correct only because `<html lang="tr">` is set.

| English | Türkçe |
|---|---|
| Chair / Dais | Başkan / Başkanlık Divanı |
| Moderator / Commenter | Yöneten Başkan / Yorumcu Başkan |
| Delegate / Delegation | Delege / Delegasyon |
| Committee / Topic / Agenda | Komite / Gündem Maddesi / Gündem |
| Session code / Chair password | Oturum kodu / Başkan şifresi |
| Roll Call / Quorum | Yoklama / Yeter sayı |
| Present / Present and Voting / Absent | Mevcut / Mevcut ve oy kullanıyor / Yok |
| Observer | Gözlemci |
| General Speakers' List | Konuşmacı Listesi |
| Speaking time / Total / Remaining | Konuşma süresi / Toplam süre / Kalan süre |
| Yield | Sözü devret (Başkana / bir deleguya / sorulara) |
| Moderated / Unmoderated Caucus | Moderasyonlu Tartışma / Moderasyonsuz Tartışma |
| Consultation of the Whole | Genel İstişare |
| Tour de Table | Tur Usulü Konuşma |
| Motion / Second | Önerge / Destekle |
| Point of Order | Usul İtirazı |
| Point of Personal Privilege | Kişisel Ayrıcalık |
| Point of Parliamentary Inquiry | Usul Sorusu |
| Point of Information | Bilgi Sorusu |
| Right of Reply | Cevap Hakkı |
| Suspend / Adjourn / Close debate | Oturuma ara ver / Oturumu kapat / Tartışmayı kapat |
| Working Paper / Draft Resolution | Çalışma Kâğıdı / Karar Tasarısı |
| Amendment (friendly / unfriendly) | Değişiklik Önergesi (dostane / dostane olmayan) |
| Sponsor / Signatory | Sunucu / İmzacı |
| Position Paper | Pozisyon Belgesi |
| For / Against / Abstain / Pass | Kabul / Ret / Çekimser / Pas |
| Passed / Failed | Kabul edildi / Reddedildi |
| Veto | Veto |
| Scoreboard / Chat / Gavel | Puan Tablosu / Sohbet / Tokmak |
