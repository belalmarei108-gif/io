// Service worker بسيط: بس عشان اللعبة تنثبّت كتطبيق. ما في fetch handler أبداً
// (معالج فاضي بيبطّئ كل طلب على بعض التلفونات).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
