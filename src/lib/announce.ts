export const ANNOUNCER_ID = "announcer";

/** Reads a short message to screen readers through the page’s shared live region. */
export function announce(message: string) {
  const region = document.getElementById(ANNOUNCER_ID);
  if (!region) return;

  // Clear first: the same message twice in a row is read again only after a change.
  region.textContent = "";
  setTimeout(() => {
    region.textContent = message;
  }, 100);
}
