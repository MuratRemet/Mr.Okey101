// OQTime service worker (minimaal).
// Bewust nog geen offline-cache: scores en tafelstatus moeten altijd actueel zijn.
// Offline-ondersteuning en pushmeldingen komen in een latere versie.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
