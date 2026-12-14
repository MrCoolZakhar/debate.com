'use client';
// Gavelling Crisis: "Set Up Your Crisis", the step-by-step flow for the organiser and the Crisis Director.
// One full-window page above the crisis sidebar: the mark and "Save and finish later" on top, a stepper (five steps, ticks
// where done, click to go back), ONE step per screen, Back and Continue at the bottom. Everything saves as you go (step 1 when
// you leave it, the others the moment you change something), so leaving never loses anything. The step you are on is kept in
// the address (?step=). Which steps are done comes from the data itself (setupSteps.ts), the same rule Manage, Crisis uses.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError, loadResources, patchSettings } from '@/lib/crisis/api';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import { Btn, Card, CK, MotionStyles, scenarioLabel, useScrollLock } from '../../crisisKit';
import { crisisBase, useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import MapStep from './MapStep';
import StepCharacters from './StepCharacters';
import StepName from './StepName';
import StepResources, { type ResourceData } from './StepResources';
import StepTeam from './StepTeam';
import { Panel, StepHeading } from './setupFlowKit';
import { SETUP_STEPS, computeSetup, type StepKey } from './setupSteps';

/** A step that needs saving when you leave it registers its save here. It answers false to say "stay, something is missing". */
export type SaveRegistrar = (save: (() => Promise<boolean>) | null) => void;

type Step = StepKey | 'done';
const KEY = 'crisis-setup';

const isStep = (s: string | null): s is Step => s === 'done' || SETUP_STEPS.some((x) => x.key === s);

const CSS = `
.sf-step-label { display: none; }
.sf-step.sf-current .sf-step-label { display: inline; }
@media (min-width: 900px) { .sf-step .sf-step-label { display: inline; } }
.sf-top-name { display: none; }
@media (min-width: 760px) { .sf-top-name { display: block; } }
`;

export default function SetupFlow() {
  const v = useCrisis();
  if (!v.director) {
    return (
      <Card style={{ marginTop: 8, maxWidth: 560 }}>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: CK.ink }}>Set Up Your Crisis</h1>
        <p style={{ margin: '8px 0 12px', fontSize: 14, color: CK.inkSoft }}>Only the organiser or the Crisis Director can set up the crisis.</p>
        <Link href={crisisBase(v.ref)} style={{ fontSize: 14, fontWeight: 700, color: CK.forest, textDecoration: 'underline' }}>Go to the crisis</Link>
      </Card>
    );
  }
  return <FlowBody />;
}

function FlowBody() {
  const { ref, core, conference, role, reloadCore } = useCrisis();
  const router = useRouter();
  useScrollLock();

  const [step, setStep] = useState<Step>(() => {
    if (typeof window === 'undefined') return 'name';
    const q = new URLSearchParams(window.location.search).get('step');
    return isStep(q) ? q : 'name';
  });
  const base = crisisBase(ref);
  const go = useCallback((s: Step) => {
    setStep(s);
    replaceUrlInPlace(`${base}/setup?step=${s}`);
  }, [base]);

  // Resources are read here so the stepper can tick the step, and the resources step shares the same list.
  const [res, setRes] = useState<ResourceData | null>(null);
  const reloadRes = useCallback(() => {
    loadResources(ref).then(setRes).catch((e) => notifyErr(crisisError(e, 'Could not load the resources.'), KEY));
  }, [ref]);
  useEffect(() => { reloadRes(); }, [reloadRes]);

  const progress = useMemo(
    () => computeSetup({ crisis: core.crisis, characters: core.characters, resourceTypes: res?.types.length ?? 0, members: core.members }),
    [core.crisis, core.characters, core.members, res],
  );

  // The leaving step's save, if it has one.
  const saver = useRef<(() => Promise<boolean>) | null>(null);
  const registerSave = useCallback<SaveRegistrar>((fn) => { saver.current = fn; }, []);
  const [navBusy, setNavBusy] = useState(false);
  const leave = useCallback(async (then: () => void, force = false) => {
    if (navBusy) return;
    setNavBusy(true);
    try {
      const ok = saver.current ? await saver.current() : true;
      if (ok || force) then();
    } finally { setNavBusy(false); }
  }, [navBusy]);

  const finishLater = () => {
    void leave(() => {
      notifyOk('Saved. You can carry on any time.', KEY);
      router.push(role === 'organiser' ? `/manage/${conference.slug}/crisis` : base);
    }, true);
  };

  const skipResources = async () => {
    if (navBusy) return;
    setNavBusy(true);
    try {
      await patchSettings(ref, { setupSkipped: { resources: true } });
      await reloadCore();
      go('team');
    } catch (e) {
      notifyErr(crisisError(e, 'Could not skip this step.'), KEY);
    } finally { setNavBusy(false); }
  };

  const idx = SETUP_STEPS.findIndex((s) => s.key === step);
  const prev = idx > 0 ? SETUP_STEPS[idx - 1].key : null;
  const next = idx >= 0 && idx < SETUP_STEPS.length - 1 ? SETUP_STEPS[idx + 1].key : null;
  const resourcesEmpty = (res?.types.length ?? 0) === 0;

  // What the primary button at the bottom says and does.
  let primary: { label: string; onClick: () => void; disabled?: boolean } | null = null;
  let reason: string | null = null;
  if (step === 'resources' && resourcesEmpty && res) primary = { label: 'Skip for now', onClick: () => { void skipResources(); } };
  else if (step === 'team') {
    primary = { label: 'Finish', onClick: () => { void leave(() => go('done')); }, disabled: !progress.hasDirector };
    if (!progress.hasDirector) reason = 'Name a Crisis Director to finish.';
  } else if (next && step !== 'map') primary = { label: 'Continue', onClick: () => { void leave(() => go(next)); } };

  return (
    <div
      aria-label="Set up your crisis"
      style={{ position: 'fixed', inset: 0, zIndex: 150, display: 'flex', flexDirection: 'column', background: CK.pageBg, fontFamily: CK.font, color: CK.ink }}
    >
      <style>{CSS}</style>
      <MotionStyles />

      {/* Top bar */}
      <header className="flex items-center justify-between" style={{ gap: 12, padding: '12px clamp(14px, 3vw, 32px)', flex: 'none' }}>
        <div className="flex items-center" style={{ gap: 14, minWidth: 0 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/gavelling-lockup.webp" alt="Gavelling" style={{ height: 30, width: 'auto', flex: 'none' }} />
          <span className="sf-top-name" style={{ borderLeft: `1px solid ${CK.hair}`, paddingLeft: 14, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 11, fontWeight: 800, letterSpacing: '0.14em', color: CK.red }}>CRISIS SET-UP</span>
            <span style={{ display: 'block', fontSize: 14, fontWeight: 700, color: CK.ink, overflowWrap: 'anywhere' }}>{core.crisis.name}</span>
          </span>
        </div>
        <Btn tone="ghost" disabled={navBusy} onClick={finishLater}>Save and finish later</Btn>
      </header>

      {/* Stepper */}
      {step !== 'done' && (
        <nav aria-label="Set-up steps" style={{ padding: '2px clamp(14px, 3vw, 32px) 10px', flex: 'none' }}>
          <ol className="flex items-center" style={{ listStyle: 'none', margin: '0 auto', padding: 0, gap: 8, maxWidth: 1100 }}>
            {SETUP_STEPS.map((s, i) => {
              const current = s.key === step;
              const done = progress.done[s.key];
              return (
                <li key={s.key} className="flex items-center" style={{ flex: i === SETUP_STEPS.length - 1 ? '0 0 auto' : '1 1 0', gap: 8, minWidth: 0 }}>
                  <button
                    type="button"
                    onClick={() => { if (!current) void leave(() => go(s.key)); }}
                    aria-current={current ? 'step' : undefined}
                    className={`sf-step ${current ? 'sf-current' : ''} flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]`}
                    style={{ gap: 8, border: 0, background: 'transparent', cursor: current ? 'default' : 'pointer', padding: 2, borderRadius: 99, fontFamily: CK.font, flex: 'none' }}
                  >
                    <span
                      aria-hidden
                      style={{
                        width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 800, flex: 'none',
                        background: current ? CK.redBtn : done ? CK.greenBtn : CK.card,
                        color: current || done ? '#FFFFFF' : CK.inkSoft,
                        boxShadow: current || done ? CK.shadowSm : `inset 0 0 0 1.5px ${CK.hair}`,
                      }}
                    >
                      {done && !current ? <Check size={16} strokeWidth={2.2} /> : i + 1}
                    </span>
                    <span className="sf-step-label" style={{ fontSize: 14, fontWeight: current ? 800 : 600, color: current ? CK.ink : CK.inkSoft, whiteSpace: 'nowrap' }}>
                      {s.label}
                      <span className="sr-only">{done ? ', done' : ''}</span>
                    </span>
                  </button>
                  {i < SETUP_STEPS.length - 1 && <span aria-hidden style={{ flex: 1, height: 2, borderRadius: 2, background: done ? CK.ok : CK.hair, minWidth: 8, opacity: done ? 0.55 : 1 }} />}
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      {/* The step */}
      <div style={{ flex: '1 1 0', minHeight: 0, overflowY: 'auto', padding: '6px clamp(14px, 3vw, 32px) 20px' }}>
        <div style={{ maxWidth: 1440, margin: '0 auto' }}>
          {step === 'name' && <StepName registerSave={registerSave} />}
          {step === 'map' && (
            <div>
              <StepHeading title="Map" line="Pick the map your crisis is played on." />
              <MapStep onContinue={() => go('characters')} />
            </div>
          )}
          {step === 'characters' && <StepCharacters />}
          {step === 'resources' && <StepResources data={res} reload={reloadRes} />}
          {step === 'team' && <StepTeam />}
          {step === 'done' && <Done onBack={() => go('team')} />}
        </div>
      </div>

      {/* Bottom bar */}
      {step !== 'done' && (
        <footer
          className="flex items-center justify-between"
          style={{ flex: 'none', gap: 12, padding: '12px clamp(14px, 3vw, 32px)', background: 'rgba(255,255,255,0.78)', borderTop: `1px solid ${CK.hair}`, backdropFilter: 'blur(8px)' }}
        >
          <div style={{ minWidth: 90 }}>
            {prev && <Btn tone="ghost" icon={<ArrowLeft size={15} strokeWidth={1.5} aria-hidden />} disabled={navBusy} onClick={() => { void leave(() => go(prev)); }}>Back</Btn>}
          </div>
          <span style={{ fontSize: 13, fontWeight: 600, color: CK.inkSoft }}>Step {idx + 1} of {SETUP_STEPS.length}</span>
          <div className="flex items-center justify-end" style={{ gap: 12, minWidth: 90 }}>
            {reason && <span role="status" style={{ fontSize: 13, fontWeight: 600, color: CK.red }}>{reason}</span>}
            {primary && (
              <Btn
                tone="red"
                disabled={navBusy || primary.disabled}
                onClick={primary.onClick}
                style={{ padding: '10px 20px', fontSize: 14.5 }}
              >
                {primary.label}
                {primary.label !== 'Finish' && <ArrowRight size={16} strokeWidth={1.5} aria-hidden />}
              </Btn>
            )}
          </div>
        </footer>
      )}
    </div>
  );
}

function Done({ onBack }: { onBack: () => void }) {
  const { ref, core, conference, role } = useCrisis();
  const [res, setRes] = useState<ResourceData | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadResources(ref).then((r) => { if (!cancelled) setRes(r); }).catch(() => { /* the line just stays out */ });
    return () => { cancelled = true; };
  }, [ref]);
  const progress = computeSetup({ crisis: core.crisis, characters: core.characters, resourceTypes: res?.types.length ?? 0, members: core.members });
  const director = core.members.find((m) => m.role === 'director');
  const chars = core.characters.filter((c) => c.status !== 'spare').length;
  const lines: Array<{ ok: boolean; text: string }> = [
    { ok: progress.done.name, text: `${core.crisis.name}, starting ${scenarioLabel(core.crisis.scenario_at)}` },
    { ok: progress.done.map, text: progress.done.map ? 'Map chosen' : 'No map chosen yet' },
    { ok: progress.done.characters, text: `${chars} ${chars === 1 ? 'character' : 'characters'}` },
    { ok: progress.done.resources, text: res && res.types.length > 0 ? `${res.types.length} ${res.types.length === 1 ? 'resource' : 'resources'}` : 'No resources yet' },
    { ok: progress.done.team, text: director ? `${director.display_name} is the Crisis Director` : 'No Crisis Director yet' },
  ];
  return (
    <div style={{ maxWidth: 640, margin: '4vh auto 0' }}>
      <Panel style={{ textAlign: 'center', padding: '32px 28px' }}>
        <span aria-hidden style={{ display: 'inline-grid', placeItems: 'center', width: 64, height: 64, borderRadius: '50%', background: 'rgba(61,122,82,0.14)', color: CK.ok }}>
          <Check size={32} strokeWidth={1.5} />
        </span>
        <h1 style={{ margin: '14px 0 6px', fontSize: 'clamp(24px, 2.4vw, 34px)', fontWeight: 800, color: CK.ink }}>Your Crisis Is Ready</h1>
        <p style={{ margin: '0 0 18px', fontSize: 15, color: CK.inkSoft }}>Here is what you have set up. You can change any of it later.</p>
        <ul style={{ listStyle: 'none', margin: '0 auto 22px', padding: 0, textAlign: 'left', maxWidth: 440 }}>
          {lines.map((l) => (
            <li key={l.text} className="flex items-center" style={{ gap: 10, padding: '7px 0', fontSize: 14.5, fontWeight: 600, color: l.ok ? CK.ink : CK.muted }}>
              <span aria-hidden style={{ color: l.ok ? CK.ok : CK.muted, lineHeight: 0 }}>{l.ok ? <Check size={17} strokeWidth={2} /> : <span style={{ display: 'inline-block', width: 17, height: 17, borderRadius: '50%', boxShadow: `inset 0 0 0 1.5px ${CK.hair}` }} />}</span>
              <span style={{ overflowWrap: 'anywhere' }}>{l.text}</span>
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-center flex-wrap" style={{ gap: 10 }}>
          <Link
            href={crisisBase(ref)}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 11, padding: '11px 20px', fontSize: 14.5, fontWeight: 700, textDecoration: 'none', background: CK.redBtn, color: '#FFF4E6', boxShadow: CK.shadowSm, fontFamily: CK.font }}
          >
            Open Crisis Command
          </Link>
          <Btn tone="ghost" onClick={onBack}>Back to set-up</Btn>
          {role === 'organiser' && (
            <Link href={`/manage/${conference.slug}/crisis`} style={{ fontSize: 14, fontWeight: 700, color: CK.forest, textDecoration: 'underline', padding: '0 6px' }}>Back to Manage</Link>
          )}
        </div>
      </Panel>
    </div>
  );
}
