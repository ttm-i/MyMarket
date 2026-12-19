import {initial,clone,validate,pack} from './core.js'
let db,stamp=0,queue=Promise.resolve(),failed=false
export let points=[],deviceID
export async function load(){
 db=await new Promise((ok,fail)=>{
  const req=indexedDB.open('MyMarket-v1',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('app')
  req.onsuccess=()=>ok(req.result)
  req.onerror=()=>fail(req.error)
 })
 const read=key=>new Promise((ok,fail)=>{
  const req=db.transaction('app').objectStore('app').get(key)
  req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)
 })
 // Keep the sending device identity local even when restoring a different phone's backup.
 deviceID=await new Promise((ok,fail)=>{
  const tx=db.transaction('app','readwrite'),os=tx.objectStore('app')
  const req=os.get('device')
  let id
  req.onsuccess=()=>{id=req.result||crypto.randomUUID();if(!req.result)os.put(id,'device')}
  tx.oncomplete=()=>ok(id)
  tx.onabort=()=>fail(tx.error)
 })
 const [doc,saved]=await Promise.all([read('main'),read('snapshots')])
 points=saved||[]
 stamp=doc?.stamp||0
 return doc?validate(pack('backup',doc.state),'backup').data:initial()
}
export function save(state,before,label){
 const snapshot=clone(state)
 const checkpoint=before&&{state:clone(before),date:Date.now(),label}
 queue=queue.then(()=>new Promise((ok,fail)=>{
  if(failed)return fail(Error('再読み込みしてください'))
  const tx=db.transaction('app','readwrite'),os=tx.objectStore('app')
  const req=os.get('main')
  let changed=false,updated
  req.onsuccess=()=>{
   if((req.result?.stamp||0)!==stamp){changed=true;tx.abort();return}
   if(checkpoint){updated=[checkpoint,...points].slice(0,3);os.put(updated,'snapshots')}
   os.put({stamp:stamp+1,state:snapshot},'main')
  }
  tx.oncomplete=()=>{stamp++;if(updated)points=updated;ok()}
  tx.onabort=()=>fail(Error(changed?'他の画面で変更されています':'端末への保存に失敗しました'))
 }))
 queue.catch(e=>{
  if(failed)return
  failed=true
  document.querySelector('dialog')?.close()
  const el=document.createElement('dialog')
  el.innerHTML='<h2></h2><p>保存済みの内容を保護するため、編集を停止しました。空き容量や他のタブを確認してください。</p><a href="./">再読み込み</a>'
  el.querySelector('h2').textContent=e.message
  el.oncancel=e=>e.preventDefault()
  document.body.append(el);el.showModal()
 })
 return queue
}
