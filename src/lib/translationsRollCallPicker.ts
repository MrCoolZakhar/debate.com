// The roll call's direct status picker and the resume line (owner, 21 Oct 2026).
// Each row's status is a three-segment control (Absent / Present / Present and voting;
// an observer gets Absent / Present), one tap sets that status; the letters A / P / PV
// are drawn, these full names are the titles and accessible names. On a roll call after
// a suspension (or a restart) one plain line says the statuses were kept. Read by
// src/components/RollCallPanel.tsx. Spread into every locale in translations.ts; every
// key exists in all five.
// English only: every page of the site loads this file. es, fr, ar and pt are in translationsRollCallPickerOther.ts (Vercel cost, 29 Dec 2026).
export const rollCallPickerTranslations = {
  en: {
    rollcall_resume_kept: 'Statuses kept from the last session. Change only who is different, then Begin Session.',
    rollcall_status_absent: 'Absent',
    rollcall_status_present: 'Present',
    rollcall_status_pv: 'Present and voting',
  },
};
