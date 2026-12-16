/**
 * Which run on the server belongs to this tab.
 *
 * The ID stays in memory while the page is open and is stored only as the page goes away.
 * A reload therefore picks it up again, but a duplicated tab, which copies sessionStorage
 * from a page that is still open, finds nothing and gets a run of its own.
 */
const KEY = "radar-session";

let session = sessionStorage.getItem(KEY) ?? crypto.randomUUID();
sessionStorage.removeItem(KEY);

window.addEventListener("pagehide", () => sessionStorage.setItem(KEY, session));
// The browser's back button can bring back a page that was only hidden.
window.addEventListener("pageshow", () => sessionStorage.removeItem(KEY));

export const currentSession = () => session;

export function replaceSession(): void {
  session = crypto.randomUUID();
}
