// Whether the form of an event, a year goal or a tag holds something typed and not saved: leaving the page asks first (App.tsx).
const unsaved = { event: false, goal: false, tag: false };

export const setEventUnsaved = (now: boolean) => {
  unsaved.event = now;
};
export const setGoalUnsaved = (now: boolean) => {
  unsaved.goal = now;
};
export const setTagUnsaved = (now: boolean) => {
  unsaved.tag = now;
};
export const timelineUnsaved = (): boolean => unsaved.event || unsaved.goal || unsaved.tag;
