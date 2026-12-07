import { useState } from 'react';
import { mondayOf } from './timelineLayout';

/** Which six weeks the timeline shows. Starts at the current week; Earlier/Later move three weeks. */
export function useTimelineWindow(today: string) {
  const [offsetWeeks, setOffsetWeeks] = useState(0);
  return {
    start: mondayOf(today).add({ weeks: offsetWeeks }),
    earlier: () => setOffsetWeeks((o) => o - 3),
    later: () => setOffsetWeeks((o) => o + 3),
    reset: () => setOffsetWeeks(0),
  };
}
