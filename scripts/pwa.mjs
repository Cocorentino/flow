import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { buildWidgets } from './widgets.mjs';
await buildWidgets();
const paths = [];
const base = (process.env.VITE_APP_BASE || '/').replace(/\/+$/, '/');
async function walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) await walk(p);
    else if (!['sw.js', '_headers'].includes(e.name)) paths.push(base + p.slice(5));
  }
}
await walk('dist');
const hash = createHash('sha256');
for (const path of paths) hash.update(await readFile('dist/' + path.slice(base.length)));
const version = hash.digest('hex').slice(0, 12);
await writeFile(
  'dist/sw.js',
  `const CACHE='flow-${version}';const BASE=${JSON.stringify(base)};const ASSETS=${JSON.stringify(paths)};
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith('flow-')||k.startsWith('maribor-flow-'))&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('message',e=>{if(e.data?.type==='SKIP_WAITING')self.skipWaiting();});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.open(CACHE).then(c=>c.match(BASE+'index.html'))));return;}
 if(ASSETS.includes(u.pathname))e.respondWith(caches.open(CACHE).then(async c=>(await c.match(u.pathname))||fetch(e.request)));
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(ws=>ws.length?ws[0].focus():self.clients.openWindow(BASE)));});
`,
);
const widgetWorker=await readFile('src/widgets/windows-sw.js','utf8');
await writeFile('dist/sw.js',(await readFile('dist/sw.js','utf8'))+'\n'+widgetWorker);
console.log('PWA : ' + paths.length + ' fichiers précachés, version ' + version);

