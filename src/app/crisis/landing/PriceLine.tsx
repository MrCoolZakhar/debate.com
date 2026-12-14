'use client';
// The price on /crisis, read from crisis_price() (src/lib/crisis/price.ts). Until the read lands (and in the server HTML) it shows the
// same words the database gives today, so the page always has real text. Once Crisis is no longer free the crossed-out line goes.

import { crisisPriceLines, useCrisisPrice } from '@/lib/crisis/price';
import styles from './landing.module.css';

const FALLBACK = { was: '2 credits per delegate per day', now: 'Free until 24 February 2027' };

export default function PriceLine() {
  const price = useCrisisPrice();
  const lines = price ? crisisPriceLines(price) : FALLBACK;
  const free = price ? price.free_now : true;
  const [first, ...rest] = lines.now.split(' ');
  return (
    <>
      {free && <span className={styles.priceWas}>{lines.was}</span>}
      <h2 className={styles.priceNow}>
        {free ? <><b>{first}</b> {rest.join(' ')}</> : lines.now}
      </h2>
    </>
  );
}

/** The same price as one sentence, for the guide. */
export function PriceSentence() {
  const price = useCrisisPrice();
  const lines = price ? crisisPriceLines(price) : FALLBACK;
  const free = price ? price.free_now : true;
  return <p>{free ? `Gavelling Crisis is ${lines.now.charAt(0).toLowerCase()}${lines.now.slice(1)}. After that it costs ${lines.was}.` : `Gavelling Crisis costs ${lines.now}.`}</p>;
}
