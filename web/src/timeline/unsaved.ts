// Whether the event's form, or that of a tag, holds something typed and not saved: leaving the page asks first (App.tsx).
const unsaved = { event: false, tag: false };

export const setEventUnsaved = (now: boolean) => {
  unsaved.event = now;
};
export const setTagUnsaved = (now: boolean) => {
  unsaved.tag = now;
};
export const eventUnsaved = (): boolean => unsaved.event || unsaved.tag;
