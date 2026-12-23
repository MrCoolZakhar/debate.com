'use client';
// The price on /crisis, read from crisis_price() (src/lib/crisis/price.ts). Until the read lands (and in the server HTML) it shows the
// same words the database gives today, so the page always has real text. The price after the launch is only in the guide's answer.

import { crisisPriceLines, useCrisisPrice } from '@/lib/crisis/price';
import styles from './landing.module.css';

const FALLBACK = { was: '2 credits per delegate per day', now: 'Free until 24 February 2027' };

/** Beside the buttons: what it costs today, as plain words (Peter, 22 Dec 2026: no crossed-out price, no pill). */
export default function PriceLine() {
  const price = useCrisisPrice();
  return <span className={styles.priceNow}>{price ? crisisPriceLines(price).now : FALLBACK.now}</span>;
}

/** The same price as one sentence, for the guide. */
export function PriceSentence() {
  const price = useCrisisPrice();
  const lines = price ? crisisPriceLines(price) : FALLBACK;
  const free = price ? price.free_now : true;
  return <p>{free ? `Gavelling Crisis is ${lines.now.charAt(0).toLowerCase()}${lines.now.slice(1)}. After that it costs ${lines.was}.` : `Gavelling Crisis costs ${lines.now}.`}</p>;
}
