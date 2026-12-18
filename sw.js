// Service worker for the Trinity Upload launcher.
// 1) Lets Chrome install the launcher as an app (no offline caching).
// 2) Share to Trinity Upload (18-12): when a document is shared from WhatsApp (or any app)
//    to "Trinity Upload", Android posts it to ./share-target. We keep the files in this
//    phone's storage (IndexedDB) and open the app with ?shared=1; the page then hands the
//    files to the Upload screen, where staff pick the godown and the document tile.
var DB = 'trv-share', STORE = 'files';

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

function openDb() {
  return new Promise(function (res, rej) {
    var r = indexedDB.open(DB, 1);
    r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
    r.onsuccess = function () { res(r.result); };
    r.onerror = function () { rej(r.error); };
  });
}

function saveShared(files) {
  return openDb().then(function (db) {
    return new Promise(function (res, rej) {
      var tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({ files: files, at: Date.now() }, 'pending');
      tx.oncomplete = function () { db.close(); res(); };
      tx.onerror = function () { db.close(); rej(tx.error); };
    });
  });
}

self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'POST' || !/\/share-target\/?$/.test(url.pathname)) return;
  e.respondWith((async function () {
    var n = 0;
    try {
      var form = await e.request.formData();
      var files = form.getAll('files').filter(function (f) { return f && typeof f !== 'string' && f.size > 0; });
      // Re-wrap as File so the name and type survive being stored.
      files = files.map(function (f) { return new File([f], f.name || 'shared-file', { type: f.type || '' }); });
      n = files.length;
      if (n) await saveShared(files);
    } catch (err) { n = 0; }
    return Response.redirect(new URL('./?app=1&shared=' + (n ? '1' : '0'), self.registration.scope).href, 303);
  })());
});
