// Runs in the browser before React starts (a Next.js file convention).
// Only the press feedback lives here: see src/lib/pressFeedback.ts.
import { pressNavigationStarted, startPressFeedback } from '@/lib/pressFeedback';

startPressFeedback();

export const onRouterTransitionStart = pressNavigationStarted;
