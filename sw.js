const prefix='vitamin:'+self.registration.scope+':'
const version=prefix+'5.2'
const files=['./','index.html','style.css','app.mjs','db.mjs','ui.mjs','study.mjs','media.mjs',
  'manifest.webmanifest','icon-192.png','icon-512.png','orange.svg'].map(f=>new URL(f,self.registration.scope).href)
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(async c=>{
  await c.addAll(files.map(f=>new Request(f,{cache:'reload'})))
  // Keep the previous worker active during a partial Pages rollout.
  for(const [name,marker] of [['style.css','--css-version:5.2'],['app.mjs','应用 5.2']]){
    const asset=await c.match(new URL(name,self.registration.scope).href)
    if(!asset||!(await asset.text()).includes(marker))throw Error('Incomplete shell: '+name)
  }
})))
self.addEventListener('message',e=>{if(e.data==='layout-version')e.source?.postMessage({shellVersion:'5.2'})
 if(e.data==='activate')e.waitUntil(self.skipWaiting())})
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith(prefix)&&key!==version)await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url)
 url.search=''
 if(e.request.method==='GET'&&files.includes(url.href))
  e.respondWith(caches.open(version).then(async c=>(await c.match(url.href))||fetch(e.request)))
})
