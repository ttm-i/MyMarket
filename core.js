// Pure data model. Shared records carry ancestor revisions for two-way file exchange.
export const uid=()=>crypto.randomUUID()
export const clone=o=>structuredClone(o)
export const norm=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/\s/g,'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96))
export const split=v=>v.split(/[,、\n]/).map(s=>s.trim()).filter(Boolean)
export const terms=p=>[p.name,p.ruby,...split(p.aka||'')].filter(Boolean).map(norm)
export const live=rows=>rows.filter(p=>!p.deleted)
export const match=(rows,q)=>live(rows).find(p=>norm(p.name)===norm(q))||live(rows).find(p=>terms(p).includes(norm(q)))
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
export function zones(state){
 const map=new Map()
 for(const s of state.shelves)for(const face of s.faces)
  face.parts.forEach((part,i)=>map.set(part.id,{s,face,part,i,where:s.f+'F　棚'+String(s.no).padStart(2,'0')+' '+face.name+(face.parts.length>1?' '+(i+1):'')}))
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
 return {app:'MyMarket',v:1,type,device,date:Date.now(),data}
}
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const str=x=>typeof x==='string'&&x.length<=8192
const id=x=>str(x)&&!(x in Object.prototype)&&/^[a-zA-Z0-9_-]{1,140}$/.test(x)
const name=x=>str(x)&&!!x.trim()
const num=x=>Number.isFinite(x)&&Math.abs(x)<1e6
const array=(a,f)=>Array.isArray(a)&&a.length<=50000&&a.every(f)
const need=(v,msg='ファイルの形式やデータに問題があります')=>{if(!v)throw Error(msg)}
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
function store(data){
 const {shop,shelves}=data
 if(!shop){need(shop===null&&array(shelves,()=>false));return}
 need(id(shop.id)&&name(shop.name))
 let floors=new Set()
 need(array(shop.floors,f=>Number.isInteger(f.n)&&f.n>0&&f.n<101&&!floors.has(f.n)&&floors.add(f.n)&&
 array(f.outline,point)&&f.outline.length>=3&&array(f.walls,w=>array(w,point))&&array(f.boxes,b=>array(b,num)&&b.length===4)&&
 array(f.marks,m=>Array.isArray(m)&&m.length===4&&num(m[0])&&num(m[1])&&['ev','escalator','stairs','coffee','cake','scan','in','wc','register','zone'].includes(m[2])&&name(m[3])) )&&floors.size)
 const parts=new Set()
 records(shelves,s=>validRev(s)&&floors.has(s.f)&&[s.x,s.y,s.angle,s.w,s.h].every(num)&&s.w>0&&s.h>0&&Number.isInteger(s.no)&&
 typeof s.double==='boolean'&&(!s.corners||(array(s.corners,point)&&s.corners.length===4))&&array(s.faces,face=>{
 let last=0
 return name(face.name)&&array(face.parts,p=>{
 if(!id(p.id)||parts.has(p.id)||!num(p.end)||p.end<=last||!str(p.tags)||!str(p.aliases))return false
 parts.add(p.id);last=p.end;return true
 })&&last===1
 })&&s.faces.length===(s.double?4:1))
}
export function validate(file,expected){
 need(obj(file)&&file.app==='MyMarket'&&file.v===1,'MyMarketの対応形式（第1版）を選んでください')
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
 if(type==='store'){need(d.shop&&d.shelves.length);return file}
 const z=zones(d)
 records(d.products,x=>validRev(x)&&name(x.name)&&(!('lost' in x)||str(x.lost))&&[x.ruby,x.aka,x.unit].every(str)&&idOrBlank(x.loc)&&(!x.loc||x.deleted||z.has(x.loc)))
 records(d.sets,x=>validRev(x)&&name(x.name)&&items(x.items))
 if('list' in d)items(d.list)
 if(type==='backup'){
 const {prefs:p,session:b}=d
 items(d.list)
 records(d.history,h=>Number.isSafeInteger(h.date)&&h.date>0&&h.date<8640000000000000&&items(h.items))
 need(obj(p)&&obj(b)&&(!('merged' in d)||Number.isSafeInteger(d.merged))&&str(p.device)&&[p.edit,p.tags,p.notify,b.active].every(t=>typeof t==='boolean')&&
 ['fixed','smooth','step'].includes(p.rotation)&&num(p.offset)&&[0,1,2].includes(b.panel)&&num(b.floor)&&
 idOrBlank(b.selected)&&num(b.scroll)&&obj(b.views)&&Object.entries(b.views).every(([k,v])=>/^\d+$/.test(k)&&point(v.center)&&num(v.zoom)&&v.zoom>=1&&v.zoom<=16)&&
 str(d.draft)&&[d.dirty,d.since,d.exported].every(x=>Number.isSafeInteger(x)&&x>=0))
 }
 return file
}

// Build a dry-run. No local records are touched until the user accepts.
function content(row){
 const {rev,prev,...body}=row
 return JSON.stringify(body)
}
export function plan(local,file){
 const incoming=file.data,type=file.type
 const result={changes:[],decisions:[],conflicts:[],list:type==='list'||type==='family'?incoming.list:undefined}
 if(type==='backup'||type==='list')return result
 if(local.shop&&incoming.shop&&local.shop.id!==incoming.shop.id)throw Error('別の店舗のデータです。現在の店舗を維持しました')
 for(const key of type==='store'?['shelves']:['shelves','products','sets']){
  const rows=local[key]
  for(const remote of incoming[key]){
   const src=rows.find(x=>x.id===remote.id)
   if(src&&(src.rev===remote.rev||src.prev.includes(remote.rev)))continue
   const collision=!src&&!remote.deleted&&live(rows).find(x=>key==='products'?terms(x).some(t=>terms(remote).includes(t)):key==='sets'&&norm(x.name)===norm(remote.name))
   if(collision&&collision.prev.includes(remote.rev))continue
   const entry={key,remote,src,collision}
   if(src&&content(src)===content(remote)){
    if(!remote.prev.includes(src.rev))entry.remote=revision(src,remote)
    result.changes.push(entry)
    continue
   }
   if((remote.deleted&&!src)||(!remote.deleted&&!collision&&(!src||(!src.deleted&&remote.prev.includes(src.rev)))))result.changes.push(entry)
   else result.decisions.push(entry)
  }
 }
 return result
}
export function apply(local,file,review,answers=[],mode='none',listAnswers={}){
 if(file.type==='backup')return clone(file.data)
 let s=clone(local)
 const remap=new Map()
 if(file.type!=='list'&&file.data.shop&&!s.shop){s.shop=clone(file.data.shop);s.session.views={}}
 for(const e of [...review.changes,...review.decisions]){
  const {key,remote:r,src,collision}=e
  const decision=answers[review.decisions.indexOf(e)]
  if(review.decisions.includes(e))need(['local','remote'].includes(decision)||(collision&&decision==='both'))
  if(collision&&decision!=='both'){ 
   remap.set(r.id,collision.id)
   const chosen=s[key].find(x=>x.id===collision.id)
   Object.assign(chosen,decision==='remote'?revision({...r,id:collision.id},chosen):revision(chosen,r))
   continue
  }
  const row=decision&&src?revision(decision==='remote'?r:src,decision==='remote'?src:r):clone(r)
  if(src)Object.assign(s[key].find(x=>x.id===src.id),row)
  else s[key].push(row)
 }
 const z=zones(s)
 for(const p of live(s.products))if(p.loc&&!z.has(p.loc)){
  const old=zones(local).get(p.loc)||zones(file.data).get(p.loc)
  Object.assign(p,revision({...p,loc:'',lost:old?.where||p.loc}))
 }
 const current=new Map(live(s.products).map(p=>[p.id,p]))
 for(const i of [...s.list,...s.sets.flatMap(set=>set.items)]){
  const p=current.get(remap.get(i.pid)||i.pid)
  if(p){i.pid=p.id;i.name=p.name}
  else if(i.pid)i.pid=''
 }
 if(mode==='replace'){s.list=[];s.session=initial().session;s.draft=''}
 if(mode!=='none')for(const a of review.list){
  const p=live(s.products).find(x=>x.id===(remap.get(a.pid)||a.pid))||match(s.products,a.name)
  const row={...a,id:uid(),pid:p?.id||'',name:p?.name||a.name,status:'todo'}
  const found=s.list.find(i=>same(i,row))
  if(!found)s.list.push(row)
  else if(listAnswers[a.id]==='remote')Object.assign(found,{...row,id:found.id})
 }
 validate(pack('backup',s),'backup')
 return s
}
