// The icons of the four apps a crisis is usually run on, drawn as SVG for the picture in Tools.tsx (Peter, 22 Dec 2026: realistic
// icons of Google Sheets, Google Maps, Google Forms and WhatsApp). Only used to name the app each part of Crisis replaces.

import { useId, type CSSProperties } from 'react';

type P = { style?: CSSProperties };

function Page({ main, fold, children, style }: P & { main: string; fold: string; children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 64 64" style={style} aria-hidden="true">
      <path d="M17 3h22l14 14v39a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5Z" fill={main} />
      <path d="M39 3l14 14H43a4 4 0 0 1-4-4Z" fill={fold} />
      {children}
    </svg>
  );
}

export function SheetsIcon({ style }: P) {
  return (
    <Page main="#23A566" fold="#8ED1B1" style={style}>
      <path fillRule="evenodd" fill="#fff" d="M21 28h23v22H21Zm3 3v4.4h7V31Zm10 0v4.4h7V31Zm-10 7.2v4h7v-4Zm10 0v4h7v-4ZM24 45v2.2h7V45Zm10 0v2.2h7V45Z" />
    </Page>
  );
}

export function FormsIcon({ style }: P) {
  return (
    <Page main="#7248B9" fold="#B9A4DB" style={style}>
      {[31, 39, 47].map((y) => <g key={y} fill="#fff"><circle cx="23.5" cy={y} r="2.1" /><rect x="29" y={y - 1.7} width="15" height="3.4" rx="0.6" /></g>)}
    </Page>
  );
}

export function MapsIcon({ style }: P) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" style={style} aria-hidden="true">
      <clipPath id={id}><path d="M32 3C20.7 3 12.500 11.700 12.500 22.500c0 5.600 2.300 9.700 5.700 14.300 5.200 7.100 10.300 11.400 12 22 .2 1.300.8 2.200 1.800 2.200s1.600-.9 1.800-2.200c1.700-10.600 6.800-14.900 12-22 3.400-4.600 5.700-8.700 5.700-14.300C51.500 11.700 43.300 3 32 3Z" /></clipPath>
      <g clipPath={`url(#${id})`}>
        <rect width="64" height="64" fill="#34A853" />
        <path d="M0 0h64v64Z" fill="#4285F4" />
        <path d="M8 44 47 -2 64 0v18L20 50Z" fill="#4285F4" />
        <path d="M0 0h40L18 10 8 14Z" fill="#1A73E8" />
        <path d="M10 6 27 17.500 14 33 6 24Z" fill="#EA4335" />
        <path d="M12 36 26.500 18 38 27.500 20 48Z" fill="#FBBC04" />
        <path d="M18 2 40 0 27 17.500 14.500 11Z" fill="#1A73E8" />
      </g>
      <circle cx="32" cy="22.500" r="7.300" fill="#fff" />
    </svg>
  );
}

export function WhatsAppIcon({ style }: P) {
  return (
    <svg viewBox="-3 -3 30 30" style={style} aria-hidden="true">
      <rect x="-3" y="-3" width="30" height="30" rx="7" fill="#25D366" />
      <path fill="#fff" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}
