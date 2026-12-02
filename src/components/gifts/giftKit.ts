// ── The look shared by the two gift pop-ups (prompt 14) ─────────────────────
//
// Two themes, the same layout and sizes: 'site' (white card, ivory left column,
// ink text, the account pages' forest gradient button and ink outline button)
// and 'christmas' (the Store's Christmas red, cream buttons, gold focus rings).
// The account pages' gv-acct-btn / gv-acct-btn2 CSS is mounted only on /account,
// so the same rules are written here as gv-gift-btn / gv-gift-btn2.

export type GiftTheme = 'christmas' | 'site';

export const GIFT_THEMES: Record<GiftTheme, Record<string, string>> = {
  site: {
    '--g-card': '#FFFFFF',
    '--g-left': '#F6F1E6',
    '--g-border': '#DDD4C0',
    '--g-text': '#1C1410',
    '--g-soft': '#5A5046',
    '--g-accent': '#1B3828',
    '--g-field': '#FFFFFF',
    '--g-chip': '#F6F1E6',
    '--g-btn-bg': 'linear-gradient(90deg,#1B3828 0%,#2A5A3C 55%,#1E4A31 100%)',
    '--g-btn-fg': '#FFFFFF',
    '--g-btn2-fg': '#1C1410',
    '--g-btn2-bg': '#FFFFFF',
    '--g-btn2-hover': '#FAF8F3',
  },
  christmas: {
    '--g-card': '#5C0C14',
    '--g-left': '#3F070D',
    '--g-border': '#86222C',
    '--g-text': '#FFF8EE',
    '--g-soft': '#F3DCD6',
    '--g-accent': '#F2D27A',
    '--g-field': '#4E0A10',
    '--g-chip': '#4E0A10',
    '--g-btn-bg': '#FFF8EE',
    '--g-btn-fg': '#4E0A10',
    '--g-btn2-fg': '#FFF8EE',
    '--g-btn2-bg': 'transparent',
    '--g-btn2-hover': 'rgba(255,248,238,0.08)',
  },
};

export const GIFT_FONT = 'var(--font-brand), Inter, system-ui, sans-serif';

export const GIFT_BUTTON_CSS = `
.gv-gift-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 22px;border-radius:10px;border:none;cursor:pointer;
  background:var(--g-btn-bg);color:var(--g-btn-fg);font-family:${GIFT_FONT};font-size:16px;font-weight:700;white-space:nowrap;
  box-shadow:0 8px 18px -8px rgba(28,20,16,0.55),inset 0 1px 0 rgba(255,255,255,0.14);transition:filter 150ms ease-out,transform 150ms ease-out}
.gv-gift-btn:hover:not(:disabled){filter:brightness(1.08)}
.gv-gift-btn:active:not(:disabled){transform:scale(0.98)}
.gv-gift-btn:disabled{opacity:0.5;cursor:not-allowed}
.gv-gift-btn2{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 20px;border-radius:10px;cursor:pointer;
  background:var(--g-btn2-bg);color:var(--g-btn2-fg);border:1.5px solid var(--g-btn2-fg);font-family:${GIFT_FONT};font-size:16px;font-weight:700;white-space:nowrap;
  transition:background-color 150ms ease-out,transform 150ms ease-out}
.gv-gift-btn2:hover:not(:disabled){background:var(--g-btn2-hover)}
.gv-gift-btn2:active:not(:disabled){transform:scale(0.98)}
.gv-gift-btn2:disabled{opacity:0.45;cursor:not-allowed}
.gv-gift-link{background:none;border:none;padding:6px 4px;min-height:44px;cursor:pointer;color:var(--g-text);font-family:${GIFT_FONT};font-size:15px;font-weight:700;text-decoration:underline;text-underline-offset:3px}
.gv-gift-x{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:9999px;border:none;cursor:pointer;background:transparent;color:var(--g-text);transition:background-color 150ms ease-out}
.gv-gift-x:hover{background:var(--g-btn2-hover)}
.gv-gift-btn:focus,.gv-gift-btn2:focus,.gv-gift-link:focus,.gv-gift-x:focus{outline:none}
.gv-gift-btn:focus-visible,.gv-gift-btn2:focus-visible,.gv-gift-link:focus-visible,.gv-gift-x:focus-visible{outline:2px solid var(--g-accent);outline-offset:3px}
`;
