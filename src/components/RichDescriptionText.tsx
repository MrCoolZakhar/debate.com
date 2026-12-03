// Draws a stored conference description (see src/lib/richDescription.ts) as
// React elements. Never HTML: the stored text is parsed into runs and each run
// becomes a text node wrapped in a few known elements, so nothing a person
// types can inject markup or CSS. Sizes and colours are keys mapped to values
// in code; a link must be http(s) or mailto, opens in a new tab and is bold and
// underlined (the site's rule for every inline link).
//
// No hooks and no 'use client': it renders the same on the server and in the
// browser, so the whole text stays in the HTML for crawlers.

import { Fragment, type ReactNode } from 'react';
import { DESC_COLORS, DESC_SIZE_STYLE, parseDescription } from '@/lib/richDescription';

export default function RichDescriptionText({
  text,
  linkColor = 'var(--gv-main, currentColor)',
}: {
  text: string | null | undefined;
  /** A link's colour. On a conference page it follows the conference's own theme. */
  linkColor?: string;
}) {
  const runs = parseDescription(text);
  return (
    <>
      {runs.map((r, idx) => {
        let node: ReactNode = r.text;
        if (r.u) node = <u>{node}</u>;
        if (r.i) node = <em>{node}</em>;
        if (r.b) node = <strong style={{ fontWeight: 700 }}>{node}</strong>;
        if (r.size) node = <span style={DESC_SIZE_STYLE[r.size]}>{node}</span>;
        if (r.color) node = <span style={{ color: DESC_COLORS[r.color] }}>{node}</span>;
        if (r.href) {
          node = (
            <a
              href={r.href}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              style={{ color: linkColor, fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 }}
            >
              {node}
            </a>
          );
        }
        return <Fragment key={idx}>{node}</Fragment>;
      })}
    </>
  );
}
