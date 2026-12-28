// Pure data model. Shared records carry ancestor revisions for two-way file exchange.
export const uid=()=>crypto.randomUUID()
export const clone=o=>structuredClone(o)
export const norm=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/\s/g,'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96))
export const split=v=>v.split(/[,、\n]/).map(s=>s.trim()).filter(Boolean)
export const terms=p=>[p.name,p.ruby,...split(p.aka||'')].filter(Boolean).map(norm)
export const live=rows=>rows.filter(p=>!p.deleted)
// Catalog sections follow the kana syllabary, including voiced and small kana.
// A supplied reading may contain digits or punctuation. It is still set.
const syllables=['ぁあぃいぅうぇえぉおゔ','かがきぎくぐけげこごゕゖ','さざしじすずせぜそぞ',
 'ただちぢっつづてでとど','なにぬねの','はばぱひびぴふぶぷへべぺほぼぽ','まみむめも',
 'ゃやゅゆょよ','らりるれろ','ゎわゐゑをん']
const kanaIndex=new Map(syllables.flatMap((chars,i)=>[...chars].map(c=>[c,i])))
const kanaOrder=new Intl.Collator('ja',{numeric:true})
export function readingOf(p){
 const name=norm(p.name)
 return norm(p.ruby)||(/^[ぁ-ゖ][ぁ-ゖー]*$/.test(name)?name:'')
}
export const productFilters={
 all:['すべて',()=>true],
 reading:['よみ未設定',p=>!readingOf(p)],
 missing:['場所未登録',p=>!p.loc],
 review:['場所の再確認',p=>!!p.lost],
 multi:['複数陳列',p=>places(p).length>1]
}
export function catalogEntries(products,query,filter){
 const q=norm(query),matches=productFilters[filter][1],rows=[]
 for(const p of live(products)){
  if(!matches(p))continue
  let rank=0
  if(q){
   const keys=terms(p)
   if(!keys.some(k=>k.includes(q)))continue
   rank=keys[0]===q?0:keys.includes(q)?1:keys.some(k=>k.startsWith(q))?2:3
  }
  const reading=readingOf(p),index=reading?(kanaIndex.get(reading[0])??10):11
  const section=index===11?'よみ未設定':index===10?'その他':'あかさたなはまやらわ'[index]+'行'
  rows.push({p,rank,reading,index,section})
 }
 return rows.sort((a,b)=>a.rank-b.rank||a.index-b.index||
  kanaOrder.compare(a.reading,b.reading)||kanaOrder.compare(a.p.name,b.p.name))
}

export function exactMatches(rows,q){
 const n=norm(q),matches=live(rows).filter(p=>terms(p).includes(n))
 const named=matches.filter(p=>norm(p.name)===n)
 return named.length?named:matches
}
export function match(rows,q){
 const hits=exactMatches(rows,q)
 return hits.length===1?hits[0]:undefined
}
// A common reading alone does not make two differently named products duplicates.
export function duplicateOf(rows,p){
 const names=x=>[x.name,...split(x.aka||'')].map(norm)
 const candidates=live(rows).filter(x=>x.id!==p.id),keys=names(p)
 return candidates.find(x=>norm(x.name)===norm(p.name))||
  candidates.find(x=>names(x).some(t=>keys.includes(t)))
}
export const places=p=>p?.loc?[p.loc,...(p.extraLocs||[])]:[]
export function withPlaces(p,ids){
 const [loc='',...extraLocs]=new Set(ids.filter(Boolean))
 return {...p,loc,extraLocs}
}
export const partNumber=(face,i)=>face.reverse?face.parts.length-i:i+1
// Positions in storage always increase along the shelf. Controls use the
// customer's numbering direction, including faces numbered from the bottom.
export const sectionOrder=face=>face.reverse?[...face.parts].reverse():face.parts
export function sectionWidths(face){
 const w=face.parts.map((p,i)=>p.end-(face.parts[i-1]?.end||0))
 return face.reverse?w.reverse():w
}
export function splitSection(face,id,count){
 const i=face.parts.findIndex(p=>p.id===id)
 if(i<0||!Number.isInteger(count)||count<2||count>100)return false
 const part=face.parts[i],start=face.parts[i-1]?.end||0,end=part.end
 const step=(end-start)/count
 if(step<.01-1e-10)return false
 const pieces=Array.from({length:count},(_,j)=>({
  ...(j===(face.reverse?count-1:0)?part:{id:uid(),tags:'',aliases:''}),
  end:j===count-1?end:start+step*(j+1)
 }))
 face.parts.splice(i,1,...pieces)
 return true
}
// k is the zero-based index of the first of two neighbours in display order.
export function sectionPair(face,k){
 const i=face.reverse?face.parts.length-2-k:k
 const [lo,hi]=face.parts.slice(i,i+2)
 if(!Number.isInteger(k)||i<0||!hi)return null
 const start=face.parts[i-1]?.end||0,span=hi.end-start
 const fraction=(lo.end-start)/span
 const ratio=face.reverse?1-fraction:fraction
 const min=Math.min(.01/span,ratio,1-ratio)
 return {i,start,span,ratio,min,first:face.reverse?hi:lo,second:face.reverse?lo:hi}
}
export function resizePair(face,k,ratio){
 const pair=sectionPair(face,k)
 if(!pair||!Number.isFinite(ratio))return
 const {i,start,span,min}=pair
 const r=Math.max(min,Math.min(1-min,ratio))
 const end=start+span*(face.reverse?1-r:r)
 if(end>start&&end<face.parts[i+1].end)face.parts[i].end=end
}
export function joinSections(face,k,keep){
 const pair=sectionPair(face,k)
 if(!pair)return
 const {i,first,second}=pair
 if(keep!==first.id&&keep!==second.id)return
 const combined=key=>[...new Set([...split(first[key]),...split(second[key])])].join('、')
 const tags=combined('tags'),aliases=combined('aliases')
 if(tags.length>8192||aliases.length>8192)return
 face.parts.splice(i,2,{...(keep===first.id?first:second),end:face.parts[i+1].end,tags,aliases})
 return keep===first.id?second.id:first.id
}
export const same=(a,b)=>!!(a.pid&&a.pid===b.pid)||norm(a.name)===norm(b.name)
export const item=(name,p)=>({id:uid(),pid:p?.id||'',name:p?.name||name,qty:'',unit:p?.unit||'',memo:'',status:'todo'})
export const initial=()=>({shop:null,shelves:[],products:[],sets:[],list:[],history:[],
 prefs:{device:'',edit:true,tags:true,rotation:'fixed',offset:0,notify:true},session:{active:false,floor:1,panel:1,views:{},selected:'',scroll:0},
 dirty:0,since:Date.now(),exported:0,draft:''})
export function revision(row,other){
 const prev=new Set([...(row.prev||[]),row.rev,...(other?.prev||[]),other?.rev].filter(Boolean))
 return {...row,rev:uid(),prev:[...prev]}
}
export function update(rows,record){
 const prev=rows.find(x=>x.id===record.id)
 if(prev)Object.assign(prev,revision({...prev,...record}))
 else rows.push(revision(record))
}
// The shopping row keeps its own quantity, units, memo and check state.
// A secondary placement never promotes itself ahead of the existing main.
export function registerSection(state,row,zone,existing){
 const {list,products}=state
 const p=existing||{id:uid(),name:row.name,unit:row.unit,ruby:'',aka:'',loc:''}
 if(list.some(i=>i!==row&&same(i,{pid:p.id,name:p.name})))return
 const original={pid:row.pid,name:row.name}
 const before=existing&&clone(existing),ids=places(p)
 const added=!ids.includes(zone)
 if(added)update(products,{...withPlaces(p,[...ids,zone]),lost:''})
 const current=existing||products[products.length-1]
 row.pid=current.id;row.name=current.name
 return {id:current.id,rev:current.rev,added,undo(){
  Object.assign(row,original)
  if(!added)return
  const index=products.indexOf(current)
  if(index>=0)products.splice(index,1,...(before?[before]:[]))
 }}
}
// One entry per genre, one stop per physical section. Aliases help search
// but never merge two different genres or modify the underlying shelf data.
export function genreIndex(shelves){
 const groups=new Map()
 for(const sh of [...shelves].sort((a,b)=>a.f-b.f||a.no-b.no)){
  for(const face of sh.faces)for(const part of sectionOrder(face)){
   const seen=new Set()
   for(const name of split(part.tags)){
    const key=norm(name)
    if(!key||seen.has(key))continue
    seen.add(key)
    if(!groups.has(key))groups.set(key,{name,ids:[],floors:new Set(),terms:new Set([key])})
    const g=groups.get(key)
    g.ids.push(part.id);g.floors.add(sh.f)
    for(const alias of split(part.aliases))g.terms.add(norm(alias))
   }
  }
 }
 const compare=new Intl.Collator('ja',{numeric:true}).compare
 return Array.from(groups.values()).sort((a,b)=>compare(a.name,b.name))
}
export function zones(state){
 const map=new Map()
 for(const s of state.shelves)for(const face of s.faces)
  face.parts.forEach((part,i)=>map.set(part.id,{s,face,part,i,where:s.f+'F　棚'+String(s.no).padStart(2,'0')+' '+face.name+(face.parts.length>1?' '+partNumber(face,i):'')}))
 return map
}
export function finish(state){
 const taken=state.list.filter(i=>i.status==='done')
 if(taken.length)state.history.unshift({id:uid(),date:Date.now(),items:clone(taken)})
 state.list=state.list.filter(i=>i.status!=='done')
 state.list.forEach(i=>i.status='todo')
 state.session=initial().session
}
export function pack(type,data,device=''){
 // Older apps must reject records they cannot safely edit.
 const advanced=data.products?.some(p=>p.extraLocs?.length)||data.shelves?.some(s=>s.faces.some(f=>f.reverse))
 return {app:'MyMarket',v:advanced?2:1,type,device,date:Date.now(),data}
}
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const str=x=>typeof x==='string'&&x.length<=8192
const id=x=>str(x)&&!(x in Object.prototype)&&/^[a-zA-Z0-9_-]{1,140}$/.test(x)
const name=x=>str(x)&&!!x.trim()
const num=x=>Number.isFinite(x)&&Math.abs(x)<1e6
const array=(a,f)=>Array.isArray(a)&&a.length<=50000&&a.every(f)
const need=(v,msg='ファイルの形式やデータに問題があります')=>{if(!v)throw Error(msg)}
// Two phones may assign different IDs to an item before first sharing it.
function identities(row){return [row.id,...(row.linkedIds||[])]}
function byIdentity(rows){
 const index=new Map()
 for(const row of rows){
  need(row.linkedIds===undefined||array(row.linkedIds,id))
  for(const key of identities(row)){
   need(!index.has(key),'同じ登録IDに複数の項目が対応しています。ファイルを確認してください')
   index.set(key,row)
  }
 }
 return index
}
function link(row,other){
 const linkedIds=[...new Set([...identities(row),...identities(other)])].filter(k=>k!==other.id).sort()
 return linkedIds.length?{...row,id:other.id,linkedIds}:row
}
function records(a,f){
 const ids=new Set()
 need(array(a,x=>obj(x)&&id(x.id)&&!ids.has(x.id)&&ids.add(x.id)&&f(x)))
 return ids
}
function items(a){
 records(a,i=>name(i.name)&&(!i.pid?idOrBlank(i.pid):id(i.pid))&&[i.qty,i.unit,i.memo].every(str)&&['todo','done','skip'].includes(i.status))
 return true
}
const idOrBlank=s=>s===''||id(s)
const point=a=>Array.isArray(a)&&a.length===2&&a.every(num)
const validRev=r=>id(r.rev)&&array(r.prev,id)&&!r.prev.includes(r.rev)&&(r.deleted===undefined||typeof r.deleted==='boolean')
// Optional floor annotations use the same coordinates as fixture marks.
function validAreas(f){
 const xs=f.outline.map(p=>p[0]),ys=f.outline.map(p=>p[1])
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys)
 return array(f.areaLabels,m=>Array.isArray(m)&&m.length===3&&num(m[0])&&num(m[1])&&
  m[0]>=minX&&m[0]<=maxX&&m[1]>=minY&&m[1]<=maxY&&name(m[2])&&m[2].length<=32)&&f.areaLabels.length<=100
}
function store(data){
 const {shop,shelves}=data
 if(!shop){need(shop===null&&array(shelves,()=>false));return}
 need(id(shop.id)&&name(shop.name))
 let floors=new Set()
 need(array(shop.floors,f=>Number.isInteger(f.n)&&f.n>0&&f.n<101&&!floors.has(f.n)&&floors.add(f.n)&&
 array(f.outline,point)&&f.outline.length>=3&&
 (f.areaLabels===undefined||validAreas(f))&&array(f.walls,w=>array(w,point))&&array(f.boxes,b=>array(b,num)&&b.length===4)&&
 array(f.marks,m=>Array.isArray(m)&&m.length===4&&num(m[0])&&num(m[1])&&['ev','escalator','stairs','coffee','cake','scan','in','wc','register','zone'].includes(m[2])&&name(m[3])) )&&floors.size)
 const parts=new Set()
 records(shelves,s=>validRev(s)&&floors.has(s.f)&&[s.x,s.y,s.angle,s.w,s.h].every(num)&&s.w>0&&s.h>0&&Number.isInteger(s.no)&&
 typeof s.double==='boolean'&&(!s.corners||(array(s.corners,point)&&s.corners.length===4))&&array(s.faces,face=>{
 let last=0
 return name(face.name)&&(face.reverse===undefined||typeof face.reverse==='boolean')&&array(face.parts,p=>{
 if(!id(p.id)||parts.has(p.id)||!num(p.end)||p.end<=last||!str(p.tags)||!str(p.aliases))return false
 parts.add(p.id);last=p.end;return true
 })&&last===1
 })&&s.faces.length===(s.double?4:1))
}
export function validate(file,expected){
 need(obj(file)&&file.app==='MyMarket'&&[1,2].includes(file.v),'MyMarketの対応形式（第1版・第2版）を選んでください')
 const {data:d,type}=file
 need(!JSON.stringify(file).includes('"__proto__":'))
 need(obj(d)&&type===expected&&['list','family','store','backup'].includes(type),'ファイルの種類が違います')
 need((file.senderID===undefined||id(file.senderID))&&(file.device===undefined||str(file.device))&&(file.date===undefined||Number.isFinite(file.date)))
 const fields={
  list:['list'],store:['shop','shelves'],
  family:['shop','shelves','products','sets','list'],backup:[...Object.keys(initial()),'merged']
 }
 need(Object.keys(d).every(k=>fields[type].includes(k)))
 if(type==='list'){items(d.list);return file}
 store(d)
 if(file.v===1)need(!d.shelves.some(s=>s.faces.some(f=>f.reverse)))
 if(type==='store'){
  need(d.shop&&(d.shelves.length||d.shop.floors.every(f=>f.areaLabels?.length)))
  return file
 }
 const z=zones(d)
 records(d.products,x=>validRev(x)&&name(x.name)&&(!('lost' in x)||str(x.lost))&&[x.ruby,x.aka,x.unit].every(str)&&idOrBlank(x.loc)&&(!x.loc||x.deleted||z.has(x.loc))&&
  (x.extraLocs===undefined||(array(x.extraLocs,k=>id(k)&&k!==x.loc&&(x.deleted||z.has(k)))&&
  (!x.extraLocs.length||(file.v===2&&!!x.loc))&&new Set(x.extraLocs).size===x.extraLocs.length)))
 records(d.sets,x=>validRev(x)&&name(x.name)&&items(x.items))
 byIdentity(d.products);byIdentity(d.sets)
 if('list' in d)items(d.list)
 if(type==='backup'){
 const {prefs:p,session:b}=d
 items(d.list)
 records(d.history,h=>Number.isSafeInteger(h.date)&&h.date>0&&h.date<8640000000000000&&items(h.items))
 need(obj(p)&&obj(b)&&(!('merged' in d)||Number.isSafeInteger(d.merged))&&str(p.device)&&[p.edit,p.tags,p.notify,b.active].every(t=>typeof t==='boolean')&&
 ['fixed','smooth','step'].includes(p.rotation)&&num(p.offset)&&[0,1,2].includes(b.panel)&&num(b.floor)&&
 (b.sortedDone===undefined||array(b.sortedDone,id))&&(b.sortedSkip===undefined||array(b.sortedSkip,id))&&
 (b.genre===undefined||typeof b.genre==='boolean')&&(b.spot===undefined||idOrBlank(b.spot))&&
 (b.guide===undefined||obj(b.guide)&&typeof b.guide.open==='boolean'&&str(b.guide.query)&&str(b.guide.name)&&idOrBlank(b.guide.zone)&&num(b.guide.scroll))&&
 idOrBlank(b.selected)&&num(b.scroll)&&obj(b.views)&&Object.entries(b.views).every(([k,v])=>/^\d+$/.test(k)&&point(v.center)&&(v.fitWidth===undefined||num(v.fitWidth)&&num(v.fitHeight)&&v.fitHeight>0)&&num(v.zoom)&&v.zoom>=1&&v.zoom<=16)&&
 str(d.draft)&&[d.dirty,d.since,d.exported].every(x=>Number.isSafeInteger(x)&&x>=0))
 }
 return file
}

// Build a dry-run. No local records are touched until the user accepts.
function content(row){
 const {rev,prev,linkedIds,...body}=row
 if(!body.extraLocs?.length)delete body.extraLocs
 return JSON.stringify(body)
}
export function plan(local,file){
 const incoming=file.data,type=file.type
 const result={changes:[],decisions:[],list:type==='list'||type==='family'?incoming.list:undefined}
 if(type==='backup'||type==='list')return result
 if(local.shop&&incoming.shop&&local.shop.id!==incoming.shop.id)throw Error('別の店舗のデータです。現在の店舗を維持しました')
 // A store file without shelves updates only the supplied floors' labels.
 // Family sharing can fill an unlabelled floor but never replace its labels.
 const onlyAreas=type==='store'&&!incoming.shelves.length
 if(onlyAreas)need(local.shop,'先に店舗マップを読み込んでください')
 for(const f of incoming.shop?.floors||[]){
  if(!f.areaLabels?.length)continue
  const current=local.shop?.floors.find(t=>t.n===f.n)
  if(local.shop)need(current&&JSON.stringify(f.outline)===JSON.stringify(current.outline),'大分類のフロア形状が一致しません')
  const prev=current?.areaLabels||[]
  if(type==='family'&&prev.length||JSON.stringify(prev)===JSON.stringify(f.areaLabels))continue
  result.areaUpdates??=[]
  result.areaUpdates.push({n:f.n,labels:f.areaLabels,replace:!!prev.length})
 }
 for(const key of type==='store'?['shelves']:['shelves','products','sets']){
  const rows=local[key]
  const index=key==='shelves'?new Map(rows.map(r=>[r.id,r])):byIdentity(rows)
  const claimed=new Set()
  for(const raw of incoming[key]){
   const matches=key==='shelves'?[index.get(raw.id)]:identities(raw).map(k=>index.get(k)).filter(Boolean)
   need(new Set(matches).size<=1,'同じ商品やセットの統合先が複数あります。両端末の登録を確認してください')
   const src=matches[0]
   const remote=src&&key!=='shelves'?link(raw,src):raw
   if(src){
    need(!claimed.has(src.id),'複数の項目が同じ登録先に対応しています。統合を中止しました')
    claimed.add(src.id)
   }
   if(src&&(src.rev===remote.rev||src.prev.includes(remote.rev)))continue
   const collision=!src&&!remote.deleted&&key!=='shelves'&&(key==='products'?
    duplicateOf(rows,remote):live(rows).find(x=>norm(x.name)===norm(remote.name)))
   if(collision&&collision.prev.includes(remote.rev))continue
   const entry={key,remote,src,collision}
   if(src&&content(src)===content(remote)){
    if(!remote.prev.includes(src.rev))entry.remote=revision(remote,src)
    result.changes.push(entry)
    continue
   }
   if((remote.deleted&&!src)||(!remote.deleted&&!collision&&(!src||(!src.deleted&&remote.prev.includes(src.rev)))))result.changes.push(entry)
   else result.decisions.push(entry)
  }
 }
 return result
}
// Use the exact same product resolution and quantity comparison in the preview and save.
export function inspectList(s,items){
 const current=byIdentity(live(s.products))
 const seen=new Set(),names=new Set()
 return items.map(i=>{
  const p=current.get(i.pid)||match(s.products,i.name)
  const row={...i,pid:p?.id||'',name:p?.name||i.name,status:'todo'}
  need(!(row.pid&&seen.has(row.pid))&&!names.has(norm(row.name)),
   '受信リストの複数の品目が「'+row.name+'」に一致します。別名や送る品目を確認してください')
  seen.add(row.pid);names.add(norm(row.name))
  const own=s.list.find(o=>same(o,row))
  const kind=!own?'add':['qty','unit','memo','status'].every(k=>own[k]===row[k])?'same':'choose'
  return {row,own,kind}
 })
}
export function mergeList(next,items,mode,answers={}){
 need(mode==='add'||mode==='replace')
 const comparison=inspectList(next,items)
 if(mode==='replace'){next.list=[];next.session=initial().session;next.draft=''}
 for(const {row,own,kind} of comparison){
  if(mode==='replace'||kind==='add')next.list.push({...row,id:uid()})
  else if(kind==='choose'){
   const choice=answers[row.id]
   need(choice==='local'||choice==='remote','数量・単位・メモや状態が違う品目を選んでください')
   if(choice==='remote')Object.assign(own,{...row,id:own.id})
  }
 }
 validate(pack('backup',next),'backup')
 return next
}
export function apply(local,file,review,answers=[],mode='none',listAnswers={}){
 if(file.type==='backup')return clone(file.data)
 const s=clone(local)
 const resolved=new Set()
 if(file.type!=='list'&&file.data.shop&&!s.shop){s.shop=clone(file.data.shop);s.session.views={}}
 for(const {n,labels} of review.areaUpdates||[]){
  s.shop.floors.find(f=>f.n===n).areaLabels=clone(labels)
 }
 if(file.type==='store'&&!file.data.shelves.length){
  validate(pack('backup',s),'backup')
  return s
 }
 for(const e of [...review.changes,...review.decisions]){
  const {key,remote:r,src,collision}=e
  const pos=review.decisions.indexOf(e)
  const decision=pos<0?null:answers[pos]
  if(pos>=0)need(['local','remote'].includes(decision)||(collision&&decision==='both'&&norm(collision.name)!==norm(r.name))||
   (decision==='combine'&&key==='products'&&!r.deleted&&!(src||collision).deleted))
  const target=src||(decision!=='both'&&collision)
  if(target){
   need(!resolved.has(target),'複数の変更が同じ登録先に対応しています。別名や「別々に保持」の選択を確認してください')
   resolved.add(target)
  }
  if(decision==='combine'){
   const own=src||collision
   const combined=withPlaces({...own,ruby:own.ruby||r.ruby,aka:own.aka||r.aka,unit:own.unit||r.unit},[...places(own),...places(r)])
   s.products[s.products.findIndex(v=>v.id===own.id)]=revision(link(combined,link(r,own)),r)
   continue
  }
  if(collision&&decision!=='both'){
   const idx=s[key].findIndex(x=>x.id===collision.id)
   const chosen=s[key][idx]
   const merged=decision==='remote'?revision(r,chosen):revision(chosen,r)
   s[key][idx]={...merged,id:chosen.id,linkedIds:link(r,chosen).linkedIds}
   continue
  }
  const row=decision&&src?revision(decision==='remote'?r:src,decision==='remote'?src:r):clone(r)
  if(src)s[key][s[key].findIndex(x=>x.id===src.id)]=key==='shelves'?row:link(row,r)
  else s[key].push(row)
 }
 if(file.type!=='list'){
  const z=zones(s),oldZones=zones(local),remoteZones=zones(file.data)
  for(const p of live(s.products)){
   const ids=places(p),missing=ids.filter(k=>!z.has(k))
   if(!missing.length)continue
   const lost=missing.map(k=>oldZones.get(k)?.where||remoteZones.get(k)?.where||k).join('、')
   Object.assign(p,revision(withPlaces({...p,lost},ids.filter(k=>z.has(k)))))
  }
  const current=byIdentity(live(s.products))
  const received=new Set(review.changes.filter(e=>e.key==='products'&&!e.src&&!e.remote.deleted).map(e=>e.remote.id))
  const additions=new Map(live(s.products).filter(p=>received.has(p.id)).map(p=>[norm(p.name),p]))
  for(const i of [...s.list,...s.sets.flatMap(set=>set.items)]){
   const p=i.pid?current.get(i.pid):additions.get(norm(i.name))
   if(p){i.pid=p.id;i.name=p.name}
   else if(i.pid)i.pid=''
  }
 }
 if(mode!=='none')return mergeList(s,review.list,mode,listAnswers)
 validate(pack('backup',s),'backup')
 return s
}
