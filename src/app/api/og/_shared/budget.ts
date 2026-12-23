/**
 * The time a card may spend on its images. A link preview is fetched by the SENDER's phone while
 * they type, and WhatsApp sends the message with no picture when the image is slow. Whatever is
 * not ready in time is left off and the card is marked degraded (a 5-minute cache), so the next
 * request draws it in full. Load a card's images together, each through this.
 */
const ASSET_BUDGET_MS = 2500;

export function withinBudget<T>(p: Promise<T | null>, onLate: () => void): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      onLate();
      resolve(null);
    }, ASSET_BUDGET_MS);
  });
  return Promise.race([p.catch(() => null), late]).finally(() => clearTimeout(timer));
}
