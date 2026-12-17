'use client';

// Gift 17 of the advent calendar (Peter, 17 Dec 2026): 30 MUN stickers for WhatsApp. Design canvas "Advent Gifts
// 8 to 20", boards "Gift 17 (laptop)" and "Gift 17 (phone)". 12 previews (pictures, not buttons) and ONE button for
// the whole pack; people make them stickers inside WhatsApp with its own Create button. Files are plain public
// CDN objects (src/lib/adventStickers.ts): no route, no next/image, no database.
//
// The download: everywhere but an iPhone or iPad it is a plain <a download> to the zip. On an iPhone or iPad that
// can share files (navigator.canShare with a test PNG) the press fetches the 30 PNGs once and opens the share
// sheet, so they can all be saved to Photos (a zip lands in Files, where WhatsApp cannot pick from it). Safari may
// refuse a share that comes too long after the press (NotAllowedError): the button then reads "Save the pictures"
// and the next press shares the files already held, with nothing awaited first. Closing the sheet (AbortError) says
// nothing. A failed fetch or any other failure goes to the zip, so the pack always arrives.

import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { STICKER_PACK_URL, STICKER_PREVIEWS, STICKER_SLUGS, stickerThumb, stickerUrl } from '@/lib/adventStickers';

const FOREST = '#1B3828';
const BODY = '#4A3F35';

const CSS = `
.sk{position:relative;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;margin-top:12px;border-radius:20px;padding:30px 40px;color:#1C1410;
  background:radial-gradient(70% 60% at 70% 20%,#FFF6CF 0%,#F3EEDF 55%,#E9E1CB 100%);box-shadow:0 20px 44px rgba(0,0,0,.5);
  overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:rgba(27,56,40,.35) transparent}
.sk::-webkit-scrollbar{width:6px}
.sk::-webkit-scrollbar-thumb{background:rgba(27,56,40,.35);border-radius:3px}
.sk-body{margin:auto 0;display:grid;grid-template-columns:340px minmax(0,1fr);grid-template-areas:"head grid" "act grid";column-gap:36px;row-gap:16px;align-content:center;align-items:center;min-width:0}
.sk-head{grid-area:head;display:flex;flex-direction:column;gap:16px;align-self:end;min-width:0}
.sk-act{grid-area:act;display:flex;flex-direction:column;gap:16px;align-self:start;min-width:0}
.sk-eyebrow{margin:0;font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:#9E2A2B}
.sk-h{margin:0;font-size:44px;font-weight:900;letter-spacing:-.03em;line-height:1.04;color:${FOREST}}
.sk-p{margin:0;font-size:17px;line-height:1.5;color:${BODY}}
.sk-btn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:54px;border:0;border-radius:12px;cursor:pointer;
  background:linear-gradient(180deg,#24503A,${FOREST});color:#FFFFFF;font:800 17px var(--font-brand),Inter,sans-serif;text-decoration:none}
.sk-btn:disabled{cursor:progress;opacity:.8}
.sk-btn:focus{outline:none}
.sk-btn:focus-visible{outline:2px solid ${FOREST};outline-offset:3px}
.sk-steps{background:#FFFFFF;border-radius:14px;padding:16px;box-shadow:0 6px 18px rgba(27,56,40,.10)}
.sk-steps h3{margin:0;font-size:16px;font-weight:800;color:#1C1410}
.sk-steps ol{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:10px}
.sk-steps li{display:grid;grid-template-columns:24px minmax(0,1fr);gap:10px;align-items:start;font-size:14px;line-height:1.45;color:${BODY}}
.sk-steps li b{color:#1C1410}
.sk-n{width:24px;height:24px;border-radius:50%;background:${FOREST};color:#FFFFFF;display:grid;place-items:center;font-size:12px;font-weight:800}
.sk-grid{grid-area:grid;display:grid;grid-template-columns:repeat(4,minmax(0,154px));gap:20px 10px;justify-content:center;min-width:0}
.sk-grid img{display:block;width:100%;height:auto;aspect-ratio:1;object-fit:contain;filter:drop-shadow(0 6px 10px rgba(27,56,40,.22))}
@media (max-width:759px){
  .sk{padding:24px 18px}
  .sk-body{grid-template-columns:minmax(0,1fr);grid-template-areas:"head" "grid" "act";row-gap:14px}
  .sk-head,.sk-act{gap:14px}
  .sk-h{font-size:34px}
  .sk-p{font-size:15px}
  .sk-grid{grid-template-columns:repeat(4,minmax(0,82px));gap:10px 6px}
}
`;

type Device = 'ios-share' | 'mobile-zip' | 'desktop';
type Phase = 'idle' | 'fetching' | 'again';

function isIosDevice(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** Can this browser share image files? A tiny PNG File is asked about; nothing is shared. */
function canShareFiles(): boolean {
  try {
    if (typeof navigator.canShare !== 'function' || typeof navigator.share !== 'function') return false;
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], 'test.png', { type: 'image/png' });
    return navigator.canShare({ files: [png] });
  } catch {
    return false;
  }
}

function goToPack() {
  window.location.assign(STICKER_PACK_URL);
}

export default function StickersDoorCard() {
  // Decided after mount, so the server and the first render agree (the plain zip link).
  const [device, setDevice] = useState<Device>('desktop');
  const [phase, setPhase] = useState<Phase>('idle');
  const filesRef = useRef<File[] | null>(null);
  const fetchingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const ios = isIosDevice();
    const next: Device = ios && canShareFiles() ? 'ios-share' : ios || /Android/i.test(navigator.userAgent) ? 'mobile-zip' : 'desktop';
    const id = window.setTimeout(() => { if (mountedRef.current) setDevice(next); }, 0);
    return () => { mountedRef.current = false; window.clearTimeout(id); };
  }, []);

  // Nothing is awaited between the press and navigator.share when the files are already held.
  function share(files: File[]) {
    navigator.share({ files }).then(
      () => { if (mountedRef.current) setPhase('idle'); },
      (err: unknown) => {
        const name = (err as { name?: string } | null)?.name;
        if (name === 'AbortError' || name === 'NotAllowedError') {
          // Closed by the person, or refused because the fetch took too long: the next press shares what is held.
          if (mountedRef.current) setPhase('again');
          return;
        }
        goToPack();
      },
    );
  }

  async function press() {
    if (filesRef.current) { share(filesRef.current); return; }
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    setPhase('fetching');
    let files: File[];
    try {
      files = await Promise.all(STICKER_SLUGS.map(async (slug) => {
        const res = await fetch(stickerUrl(slug));
        if (!res.ok) throw new Error('sticker');
        const blob = await res.blob();
        return new File([blob], `${slug}.png`, { type: 'image/png' });
      }));
    } catch {
      fetchingRef.current = false;
      if (mountedRef.current) goToPack();
      return;
    }
    fetchingRef.current = false;
    filesRef.current = files;
    if (!mountedRef.current) return;
    setPhase('idle');
    share(files);
  }

  const label = phase === 'fetching' ? 'Getting the stickers' : phase === 'again' ? 'Save the pictures' : 'Download the pack';
  const button = device === 'ios-share' ? (
    <button type="button" className="sk-btn" onClick={() => { void press(); }} disabled={phase === 'fetching'}>
      <Download size={20} strokeWidth={1.8} aria-hidden />
      {label}
    </button>
  ) : (
    <a className="sk-btn" href={STICKER_PACK_URL} download="Gavelling-Stickers.zip">
      <Download size={20} strokeWidth={1.8} aria-hidden />
      Download the pack
    </a>
  );

  const firstStep = device === 'ios-share'
    ? <>Tap Download the pack, then <b>Save Images</b>. They go to your photos.</>
    : device === 'mobile-zip'
    ? <>Download the pack and open it. The pictures are inside.</>
    : <>Download the pack on your phone, or send it there from your computer.</>;

  return (
    <div className="sk">
      <style>{CSS}</style>
      <div className="sk-body">
        <div className="sk-head">
          <p className="sk-eyebrow">Gift 17 · WhatsApp stickers</p>
          <h2 className="sk-h">Stickers for Your MUN Chats</h2>
          <p className="sk-p">{STICKER_SLUGS.length} stickers for the group chat, the delegation chat and the committee chat.</p>
        </div>
        <div className="sk-grid">
          {STICKER_PREVIEWS.map((s) => (
            // eslint-disable-next-line @next/next/no-img-element -- a plain CDN object URL on purpose (no next/image, no render route)
            <img key={s.slug} src={stickerThumb(s.slug)} alt={s.alt} width={154} height={154} decoding="async" draggable={false} />
          ))}
        </div>
        <div className="sk-act">
          {button}
          <div className="sk-steps">
            <h3>Use Them in WhatsApp</h3>
            <ol>
              <li><span className="sk-n" aria-hidden>1</span><span>{firstStep}</span></li>
              <li><span className="sk-n" aria-hidden>2</span><span>Open a chat, open your stickers and tap <b>Create</b>.</span></li>
              <li><span className="sk-n" aria-hidden>3</span><span>Pick a picture and send it. It stays in your stickers.</span></li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
