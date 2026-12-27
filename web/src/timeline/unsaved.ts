// Whether the event's form holds something typed and not saved: leaving the page asks first (App.tsx).
let unsaved = false;

export const setEventUnsaved = (now: boolean) => {
  unsaved = now;
};
export const eventUnsaved = (): boolean => unsaved;
