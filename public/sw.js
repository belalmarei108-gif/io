// Service worker بسيط: بيخلّي اللعبة «تطبيق» قابل للتثبيت (للبلاي ستور/الشاشة الرئيسية).
// ما بيخزّن شي عشان دايمًا تجيك آخر نسخة.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
