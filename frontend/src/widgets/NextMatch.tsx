// Fallback for the web (and anywhere without a native widget): nothing to update. iOS and Android use NextMatch.ios.tsx and
// NextMatch.android.tsx, picked by the bundler.
import type { NextMatchProps } from './data';

const none = {
  updateSnapshot: (_props: NextMatchProps) => undefined,
  updateTimeline: (_entries: { date: Date; props: NextMatchProps }[]) => undefined,
  reload: () => undefined,
};
export default none;
