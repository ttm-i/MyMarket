import {productFilters,catalogEntries,readingOf,registerSection,genreIndex,exactMatches,duplicateOf,places,withPlaces,sectionOrder,sectionWidths,splitSection,sectionPair,resizePair,joinSections,uid,initial,clone,norm,terms,match,live,item,same,finish,update,revision,zones,apply,plan,inspectList,pack,validate} from './core.js'
import {load,save,points,deviceID} from './storage.js'
import {$,esc,icon,input,btn,square,row,submit,empty,info,modal,close,sheet,toast,date,confirmAction} from './ui.js'
import {shapes,diagram,renderMap,enableRotation,stopRotation} from './map.js'

const VERSION='0.16.0'

// iOS 27 PWA scroll edge workaround. Keep the strip outside the re-rendered app.
if (/\biPhone\b/i.test(navigator.userAgent) &&
    (navigator.standalone === true || matchMedia('(display-mode: standalone)').matches)) {
 const strip=document.createElement('div')
 strip.className='ios-status-strip'
 strip.setAttribute('aria-hidden','true')
 document.body.prepend(strip)
}

const root=$('#app'),file=$('#file'),tabs=[['list','リスト','ShoppingBasket'],['map','マップ','Map'],['products','商品','Boxes'],['settings','設定','Settings']]
let s,z,tab='list',map,productQuery='',waiting,importType,compact=new Set(),expanded=new Set()
let picker=null,editor=false,setDraft,exportRequest,lastRemoved,ime='',historyQuery='',mapHint=null
const idIn=(rows,id)=>rows.find(x=>x.id===id)
const product=id=>idIn(live(s.products),id)
const getItem=id=>idIn(s.list,id)
const active=()=>tab==='shopping'
const session=()=>s.session
const zoneOf=i=>z.get(product(i.pid)?.loc)
const currentFloor=()=>s.shop?.floors.find(f=>f.n===(editor?editor.floor:browsing()&&browse?browse.floor:session().floor))??s.shop?.floors[0]
const amount=i=>i.qty?i.qty+i.unit:''
const pending=(rows=s.list)=>rows.filter(i=>i.status==='todo').length
const where=p=>z.get(p?.loc)?.where||'場所未登録'
const sections=()=>[...(s.shop?.floors||[])].sort((a,b)=>b.n-a.n)
const group=(title,body)=>'<div class="group"><h3>'+esc(title)+'</h3>'+body+'</div>'
const backTitle=(t,back='tab:list',more='')=>'<header>'+square(back,'戻る','ChevronLeft')+'<h2>'+esc(t)+'</h2>'+more+'</header>'
const floating=(ic,t,a)=>btn(a,t,ic,'primary wide')
const block=(title,t,button)=>'<section class="center">'+icon('Map',46)+'<h2>'+title+'</h2>'+info(t)+button+'</section>'
const loadStoreButton=()=>floating('FileUp','店舗データを読み込む','import:store')
const pills=()=>'<div class="shortcuts">'+btn('quick:often','よく買う','Clock3')+btn('quick:all','商品一覧','Boxes')+btn('sets','セット','CookingPot')+'</div>'
const others=p=>p?.extraLocs?.length?'ほか'+p.extraLocs.length+'か所':''
const locationText=p=>[where(p),z.get(p?.loc)?.part.tags,others(p)].filter(Boolean).join('　')
const chooseName='同じ読みや別名の商品があります。候補を選んでください'
function matchesInput(q){
 const rows=search(q)
 const exact=exactMatches(rows,q)
 return {rows,ambiguous:exact.length>1,hit:rows.length===1?rows[0]:exact[0]}
}
const qbox=(value='',ph='商品名・よみ・別名で検索')=>'<div class="search">'+icon('Search')+'<input type="search" autocomplete="off" id="query" aria-label="検索" placeholder="'+ph+'" value="'+esc(value)+'"></div>'
const details=(name,sub)=>'<span class="grow">'+esc(name)+(sub?'<small>'+esc(sub)+'</small>':'')+'</span>'
const formValue=(f,key)=>String(f[key]??'').trim()
const device=()=>s.prefs.device||'名前未設定'
let importing=false
function persist(important=0,before,label){
 if(importing)return Promise.resolve()
 if(important){if(!s.dirty)s.since=Date.now();s.dirty+=important}
 return save(s,before,label)
}
function refresh(important=0){close();render();persist(important)}
function warnBackup(){return s.prefs.notify&&s.dirty>0&&(s.dirty>=50||Date.now()-s.since>=30*86400000)}
function prepRow(i){
 const status=i.status==='done'?'取得済み':i.status==='skip'?'見送り':''
 return '<div class="item prep '+i.status+'">'+
  btn('remove:'+i.id,'削除',null,'swipeDelete','disabled')+
  '<button class="prepEdit" data-act="detail:'+i.id+'" aria-haspopup="dialog">'+
  '<span class="itemname grow"><span>'+esc(i.name)+'</span>'+(i.memo?'<small>'+esc(i.memo)+'</small>':'')+'</span>'+
  (status?'<span class="itemStatus">'+status+'</span>':'')+
  '<span class="amount">'+esc(amount(i))+'</span></button></div>'
}

// The exposed action always requires a separate tap, even after a full swipe.
function bindSwipes(list){
 let drag,ignoreClick=false
 function settle(row,open){
  row.classList.remove('dragging')
  row.classList.toggle('revealed',open)
  row.querySelector('.swipeDelete').disabled=!open
  row.style.removeProperty('--shift')
 }
 function dismiss(except){
  const open=list.querySelector('.revealed')
  if(open&&open!==except)settle(open,false)
 }
 list.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  ignoreClick=false
  const row=e.target.closest('.prep')
  dismiss(row)
  const front=e.target.closest('.prepEdit')
  if(!front)return
  drag={row,id:e.pointerId,x:e.clientX,y:e.clientY,width:row.querySelector('.swipeDelete').offsetWidth,
   open:row.classList.contains('revealed')}
  front.setPointerCapture(e.pointerId)
 }
 list.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!drag.moving){
   if(Math.max(Math.abs(dx),Math.abs(dy))<8)return
   ignoreClick=true
   if(Math.abs(dy)>=Math.abs(dx)){drag=null;return}
   drag.moving=true
   drag.row.classList.add('dragging')
  }
  drag.shift=Math.max(-drag.width,Math.min(0,dx-(drag.open?drag.width:0)))
  drag.row.style.setProperty('--shift',drag.shift+'px')
 }
 list.onpointerup=list.onpointercancel=list.onlostpointercapture=e=>{
  if(!drag||drag.id!==e.pointerId)return
  const {row,moving,shift,width,open}=drag
  drag=null
  if(moving)settle(row,e.type==='pointerup'?shift<-width*.4:open)
  else if(open&&e.type==='pointerup'){
   settle(row,false)
   ignoreClick=true
  }
 }
 list.addEventListener('click',e=>{
  const row=e.target.closest('.prep')
  if(!row||(!e.detail&&!e.pointerType))return
  if(ignoreClick){e.stopPropagation();ignoreClick=false}
 },true)
 list.addEventListener('keydown',e=>{if(e.key==='Escape')dismiss()})
 list.onscroll=()=>{if(!drag)dismiss()}
 $('#draft').addEventListener('focus',()=>dismiss())
}
function itemRow(i){
 const p=product(i.pid),selected=session().selected===i.id&&active()
 return '<div class="item '+i.status+(selected?' current':'')+'">'+
 square('check:'+i.id,i.name+(i.status==='done'?'を未取得に戻す':'を取得済みにする'),i.status==='skip'?'SkipForward':'Check')+
 '<button data-act="locate:'+i.id+'" class="grow itemname"><span>'+esc(i.name)+'</span>'+(i.memo?'<small>'+esc(i.memo)+'</small>':'')+'</button>'+
 (others(p)?btn('places:'+i.id,others(p),null,'morePlaces'):'')+
 '<button class="amount" data-act="edit:'+i.id+'">'+esc(amount(i))+'</button>'+square('edit:'+i.id,i.name+'を編集','Ellipsis')+'</div>'
}
function listGroups(){
 const groups=sections().map(f=>f.n).concat(0)
 // Sort only a view of each floor. A check never moves the next tap target.
 const rank=new Map()
 if(active()){
  for(const id of session().sortedDone||[])rank.set(id,1)
  for(const id of session().sortedSkip||[])rank.set(id,2)
 }
 return groups.map(n=>{
  const rows=s.list.filter(i=>(zoneOf(i)?.s.f||0)===n)
  if(!rows.length)return ''
  if(active())rows.sort((a,b)=>(rank.get(a.id)||0)-(rank.get(b.id)||0)||
    (zoneOf(a)?.s.no||0)-(zoneOf(b)?.s.no||0))
  const hide=active()&&n&&n!==session().floor&&!expanded.has(n)
  return '<section class="listgroup"><button class="sectionhead" data-act="expand:'+n+'">'+(n?n+'F':icon('MapPinOff',16)+' 場所未登録')+'<span>残り '+pending(rows)+'品</span>'+(active()&&n&&n!==session().floor?icon(hide?'ChevronRight':'ChevronDown',16):'')+'</button>'+
   (hide?'':rows.map(active()?itemRow:prepRow).join(''))+'</section>'
 }).join('')
}
function listContent(){
 const l=s.list.length
 return (warnBackup()?btn('export:backup','バックアップをおすすめします','Database','note wide'):'')+
 (l?listGroups():'<div class="welcome"><img src="./basket.svg" alt=""><h2>何を買いますか？</h2><p>下の入力欄から、買いたいものを<br>ひとつずつ追加しましょう。</p></div>')+
 (!s.shop?'<button class="import" data-act="import:store"><span class="tile">'+icon('Map')+'</span>'+details('店舗データを読み込む','売り場マップを使えるようにします')+icon('ChevronRight',17)+'</button>':'')
}
function listPage(){
 const l=s.list.length
 return '<div class="page">'+
 '<div class="topline"><span class="brand">'+icon('ShoppingBasket',24)+'MyMarket</span><div>'+square('history','購入履歴','History')+square('listmenu','リストを共有・受信','Share')+'</div></div>'+
 '<div class="heading"><h1>買い物リスト</h1><b class="total" aria-live="polite">'+(l?l+'品':'')+'</b><button type="button" id="endEntry">完了</button></div>'+
 '<div class="scroll" id="mainScroll">'+listContent()+'</div><div class="compose">'+pills()+
 '<div id="suggest" role="region" aria-label="追加候補"></div><form id="newitem" class="add">'+icon('Plus')+'<span class="draft-window"><span class="consumed" aria-hidden="true"></span><span class="restored" aria-hidden="true"></span><input id="draft" maxlength="160" enterkeyhint="enter" aria-label="商品名" placeholder="商品名を入力" value="'+esc(s.draft)+'" autocomplete="off"></span><button type="button" aria-label="入力どおりに場所未登録で追加">'+icon('ArrowUp')+'</button></form>'+
 btn('start','買い物を開始','ShoppingBasket','primary wide',!l?'disabled':'')+'</div></div>'
}
function add(i){
 const found=s.list.find(x=>same(x,i))
 if(found){toast('「'+found.name+'」は追加済みです');return false}
 s.list.push(i);return true
}
function showAdded(i){
 const list=$('#mainScroll')
 const row=list?.querySelector('[data-act="detail:'+i.id+'"]')?.parentElement
 if(!row)return
 const bounds=list.getBoundingClientRect(),r=row.getBoundingClientRect()
 if(r.bottom>bounds.bottom)list.scrollTop+=r.bottom-bounds.bottom
 else if(r.top<bounds.top)list.scrollTop+=r.top-bounds.top
}
function addName(name,pid){
 name=name.trim();if(!name)return toast('商品名を入力してください')
 const i=item(name,product(pid)||match(s.products,name))
 if(!add(i))return
 if(tab==='list')s.draft=''
 refresh(1)
 if(tab==='list')showAdded(i)
 toast(i.name+'を追加しました')
}
const shelfName=k=>{
 const spot=z.get(k)
 return spot?spot.s.f+'F　棚'+String(spot.s.no).padStart(2,'0'):'場所未登録'
}
function resultRows(rows,mode){
 return rows.map(p=>{
  const added=(mode==='set'?setDraft.items:s.list).some(i=>same(i,{pid:p.id,name:p.name}))
  return '<div class="option"><button class="grow" data-act="'+(mode==='set'?'setadd:':'put:')+p.id+'">'+
   details(p.name,p.loc?'':'場所未登録')+(added?'<small>追加済み</small>':icon('Plus'))+'</button></div>'
 }).join('')
}
function search(q){
 const n=norm(q)
 const score=p=>norm(p.name)===n?0:terms(p).includes(n)?1:2
 return live(s.products).filter(p=>terms(p).some(k=>k.includes(n))).sort((a,b)=>score(a)-score(b)||a.name.localeCompare(b.name,'ja'))
}
function quick(mode){
 if(mode==='often'){
 const freq=new Map()
 for(const h of s.history)for(const i of h.items){
 const p=product(i.pid)||match(s.products,i.name)
 const key=p?.id||norm(i.name)
 freq.set(key,{name:p?.name||i.name,pid:p?.id,count:(freq.get(key)?.count||0)+1})
 }
 const list=[...freq.values()].sort((a,b)=>b.count-a.count).slice(0,30)
 modal('よく買う商品',list.length?list.map((v,k)=>row('freq:'+k,v.name,'Plus',v.count+'回')).join(''):empty('購入履歴が増えると、よく買う商品がここに並びます','Clock3'))
 sheet.freq=list;return
 }
 modal('商品一覧',qbox()+'<div id="results"></div>')
 const show=()=>$('#results').innerHTML=resultRows(search($('#query').value),'quick')||empty('商品はまだありません')
 $('#query').oninput=show;show()
}
function bindList(){
 bindSwipes($('#mainScroll'))
 const d=$('#draft'),suggestions=$('#suggest'),form=$('#newitem'),done=$('#endEntry')
 const windowEl=d.parentElement,ruler=windowEl.querySelector('.consumed')
 const restored=windowEl.querySelector('.restored')
 let composing=false,segment=null,echo=null,frame=0
 // The logical boundary outlives transient empty values. Clipping is a
 // rendering detail and must never decide which characters belong to a product.
 function clip(text){
  if(ruler.textContent===text)return
  ruler.textContent=text
  windowEl.style.setProperty('--consumed',ruler.getBoundingClientRect().width+'px')
  d.maxLength=160+text.length
 }
 const kana=text=>text.replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96))
 const starts=(text,prefix)=>kana(text).startsWith(kana(prefix))
 function sameWord(raw,reading){
  if(kana(raw)===kana(reading))return true
  return !!reading&&search(reading).some(p=>p.name===raw&&terms(p).includes(norm(reading)))
 }
 // A commit can replace several partial searches with full product names or
 // readings. Test only complete sequences, without enumerating all spellings.
 function alreadySelected(part,raw){
  if(!part||!raw||part.reading||part.fresh)return false
  const text=norm(raw)
  let offsets=new Set([0])
  for(const words of part.selections){
   const next=new Set()
   for(const i of offsets)for(const word of words){
    if(text.startsWith(word,i))next.add(i+word.length)
   }
   if(!next.size)return false
   offsets=next
  }
  return offsets.has(text.length)
 }
 function read(){
  const raw=d.value
  // Some keyboards report the full committed string again after compositionend.
  // Never strip a matching prefix in a genuinely new editing session.
  if(!segment&&echo&&raw!==s.draft&&
     (echo.full.has(kana(raw))||starts(raw,echo.prefix)||alreadySelected(echo,raw)))segment=echo
  if(!segment)return raw
  const {prefix,reading,label}=segment
  if(!raw)return ''
  if(alreadySelected(segment,raw)){
   // Typing う after ぎゅうにゅ can also begin うどん. Keep every
   // appended character searchable until the IME actually commits.
   if(composing&&starts(raw,prefix))return raw.slice(prefix.length)
   segment.full.add(kana(raw))
   return ''
  }
  // Conversion may expand a partial search into the selected product name.
  // Accept an alternate split only when the next word corroborates it.
  if(label&&label!==prefix&&starts(raw,label)&&
     (reading||!composing)&&sameWord(raw.slice(label.length),reading)){
   segment.full.add(kana(raw))
   return raw.slice(label.length)
  }
  if(starts(raw,prefix)){
   const tail=raw.slice(prefix.length)
   segment.reading=tail
   segment.full=new Set([kana(raw)])
   return tail
  }
  if(starts(prefix,raw))return ''
  // A fresh buffer or pasted replacement can contain just the next word.
  if(!reading){
   // isComposing is also true on the final rewrite. A replacement of the
   // entire buffer is not proof that the next search has begun.
   if(composing&&(segment.restarted||[...raw].length===1||search(raw).length))segment.fresh=true
   if(!segment.fresh)segment.full.add(kana(raw))
   return segment.fresh?raw:''
  }
  if(sameWord(raw,reading))return raw
  // If conversion rewrote the join, recover only the last independent
  // reading or its exact catalog conversion, never a guessed character count.
  segment.full.add(kana(raw))
  if(raw.endsWith(reading))return reading
  segment.recovered=true
  return reading
 }
 function showDraft(value){
  const raw=d.value
  const mask=!!value&&!raw.endsWith(value)
  clip(mask?'':raw.slice(0,raw.length-value.length))
  restored.textContent=mask?value:''
  windowEl.classList.toggle('between',!!raw&&!value)
 }
 function sync(){
  if(segment)segment.recovered=false
  const value=read()
  showDraft(value)
  s.draft=value
  const rows=value.trim()&&document.activeElement===d?search(value):[]
  suggestions.innerHTML=resultRows(rows.slice(0,Math.max(5,exactMatches(rows,value).length)),'quick')
  suggestions.scrollTop=0
  return value
 }
 function settle(){
  frame=0
  if(composing||!segment||!d.isConnected)return
  const value=sync()
  const {recovered}=segment
  const caret=Math.max(0,d.selectionStart-(d.value.length-value.length))
  echo=segment
  segment=null
  if(d.value!==value){
   d.value=value
   if(document.activeElement===d)d.setSelectionRange(recovered?value.length:caret,recovered?value.length:caret)
  }
  showDraft(value)
  persist()
  if(recovered&&document.activeElement===d)toast('変換前の読みで検索しています')
 }
 function afterCommit(){
  if(segment&&!frame)frame=requestAnimationFrame(settle)
 }
 function enter(p){
  const name=read().trim()
  if(!name)return toast('商品名を入力してください')
  const i=item(name,p)
  if(!add(i))return
  $('#toast').classList.remove('visible')
  echo=null
  if(composing){
   const label=(segment?.prefix||'')+i.name
   const previous=segment&&starts(d.value,segment.prefix)?segment.selections:[]
   const words=new Set([name,i.name,p?.ruby].map(norm).filter(Boolean))
   segment={prefix:d.value,label,reading:'',full:new Set([kana(d.value)]),selections:[...previous,words]}
  }else{
   segment=null
   d.value=''
   d.focus({preventScroll:true})
  }
  sync()
  $('#mainScroll').innerHTML=listContent()
  $('.heading .total').textContent=s.list.length+'品'
  $('.compose .primary').disabled=false
  persist(1)
  showAdded(i)
 }
 d.oninput=e=>{
  if(e.inputType==='insertFromComposition')composing=false
  else if(e.isComposing)composing=true
  // Safari may delete the marked range before inserting its confirmed form.
  if(e.inputType?.startsWith('delete')&&!d.value&&!composing&&!segment)echo=null
  if(['insertFromPaste','insertFromDrop','historyUndo','historyRedo'].includes(e.inputType)){
   echo=null
   if(segment&&!starts(d.value,segment.prefix))segment=null
  }
  if(echo&&e.inputType==='insertText'&&e.data&&d.value===s.draft+e.data&&(s.draft||e.data.length===1))echo=null
  if(echo&&d.value!==s.draft&&d.value&&!starts(d.value,echo.prefix)&&!echo.full.has(kana(d.value))){
   const last=echo.selections.at(-1)
   const sameEnding=echo.selections.length>1&&[...last].some(word=>word.length>1&&norm(d.value).endsWith(word))
   const replay=e.inputType==='insertFromComposition'||(sameEnding&&!search(d.value).length)
   if(!echo.reading&&!echo.fresh&&replay)echo.full.add(kana(d.value))
   else if(!alreadySelected(echo,d.value))echo=null
  }
  if($('#toast').textContent===chooseName)$('#toast').classList.remove('visible')
  sync();persist()
  if(!composing)afterCommit()
 }
 d.onfocus=()=>{
  setEntryMode(true,form)
  sync()
 }
 d.onblur=()=>{
  composing=false
  setEntryMode(false,form)
  afterCommit()
 }
 d.addEventListener('compositionstart',()=>{
  composing=true
  if(segment)segment.restarted=true
  echo=null
 })
 d.addEventListener('compositionend',()=>{composing=false;afterCommit()})
 // insertLineBreak is a separate Return, even if an IME omitted compositionend.
 d.onbeforeinput=e=>{
  if(segment&&e.inputType==='insertLineBreak'&&!e.isComposing)composing=false
 }
 d.onkeydown=e=>{
  if(e.isComposing||composing||e.keyCode===229)return
  if(e.key==='Escape')d.blur()
 }
 form.onsubmit=e=>{
  e.preventDefault()
  if(composing)return
  const value=read()
  if(!value.trim()&&(segment||echo)){
   // Return on an empty logical draft only finishes the already-added items.
   if(segment)afterCommit()
   return
  }
  const {ambiguous,hit}=matchesInput(value)
  if(ambiguous){sync();toast(chooseName);return}
  enter(hit)
 }
 for(const el of [suggestions,form.querySelector('button'),done]){
  el.onpointerdown=e=>{if(e.target.closest('button'))e.preventDefault()}
  el.onmousedown=e=>e.preventDefault()
 }
 suggestions.onclick=e=>{
  const button=e.target.closest('[data-act^="put:"]')
  if(!button)return
  e.stopPropagation()
  enter(product(button.dataset.act.slice(4)))
 }
 form.querySelector('button').onclick=()=>enter(null)
 done.onclick=()=>d.blur()
}
function amountFields(i,stepper=false){
 const quantity=stepper?'<div class="quantity"><label for="quantity">数量</label><div class="stepper">'+
  btn('decrease','数量を減らす','Minus','square','data-step="-1"')+
  '<input id="quantity" name="qty" maxlength="300" autocomplete="off" inputmode="decimal" value="'+esc(i.qty)+'">'+
  btn('increase','数量を増やす','Plus','square','data-step="1"')+'</div></div>':input('数量','qty',i.qty,'inputmode="decimal"')
 return '<div class="fields">'+quantity+input('単位','unit',i.unit,'list="units"')+'</div><datalist id="units">'+['個','本','袋','パック','箱','枚','玉','g','kg','mL','L'].map(t=>'<option>'+t+'</option>').join('')+'</datalist>'+input('メモ','memo',i.memo,'placeholder="例　薄切り"')
}
function itemDetail(i,draft=i){
 const p=product(i.pid),locs=places(p)
 const heading=p?'<h2 class="productTitle">'+esc(i.name)+'</h2>':input('商品名','name',draft.name,'required')

 modal('商品の詳細',heading+amountFields(draft,true)+
  locationFields(p)+
  row('register:'+i.id,locs.length?'商品情報を変更':'陳列場所を登録',locs.length?'Pencil':'Plus')+
  (active()?row('skip:'+i.id,i.status==='skip'?'未取得に戻す':'今回は見送る','SkipForward'):'')+
  btn('remove:'+i.id,'リストから削除','Trash2','danger wide removeItem'),
  f=>saveItem(i,{...f,name:p?i.name:f.name}),'#detailTitle',
  btn('close','キャンセル')+'<h2 id="detailTitle" tabindex="-1">商品の詳細</h2><button type="submit">保存</button>')
 const form=sheet.querySelector('form')
 form.className='prepDetail'
 mountLocations(p)
 const qty=form.elements.qty
 const minus=form.querySelector('[data-step="-1"]'),plus=form.querySelector('[data-step="1"]')
 const number=()=>{
  const v=qty.value.trim().normalize('NFKC')
  return v===''?0:/^(?:\d+\.?\d*|\.\d+)$/.test(v)?Number(v):NaN
 }
 function sync(){
  const n=number()
  minus.disabled=!(n>0&&n<=Number.MAX_SAFE_INTEGER)
  plus.disabled=!(n>=0&&n<Number.MAX_SAFE_INTEGER)
 }
 for(const button of [minus,plus])button.onclick=()=>{
  const next=number()+Number(button.dataset.step)
  qty.value=next>0?String(+next.toFixed(10)):''
  sync()
 }
 qty.oninput=sync
 sync()
}

// These maps belong to a single form. Never share their camera with a trip.
const floorAt=id=>z.get(id)?.s.f
const floorByNumber=n=>s.shop.floors.find(f=>f.n===n)
const nextSpot=(ids,id)=>ids[(Math.max(0,ids.indexOf(id))+1)%ids.length]
function locationFields(p,editable=false){
 const ids=places(p)
 if(!ids.length)return editable?row('pick','マップから位置を選ぶ','MapPin'):''
 const floors=sections().reverse().filter(f=>ids.some(id=>floorAt(id)===f.n))
 const tabs=floors.length<2?'':'<div class="floors">'+floors.map(f=>
  btn('viewfloor:'+f.n,f.n+'F　'+ids.filter(id=>floorAt(id)===f.n).length+'か所')).join('')+'</div>'
 return '<section class="locationCard" aria-label="陳列場所">'+
  '<div class="locationHeading"><h3>陳列場所'+(floors.length===1?'　'+floors[0].n+'F':'')+'</h3>'+
  (editable?btn('pick','編集','Pencil'):'')+'</div>'+tabs+
  '<div class="miniFrame"><div class="miniMap"></div><div class="miniBar">'+
  (others(p)?btn('cyclepin',others(p),'RefreshCw','cyclePin'):'')+
  '<div>'+square('minifull','階全体を表示','Maximize')+square('miniin','拡大','Plus')+square('miniout','縮小','Minus')+'</div></div></div></section>'
}
function mountLocations(p,host=sheet,start=p?.loc){
 const card=host.querySelector('.locationCard')
 if(!card)return
 const ids=places(p)
 let current=ids.includes(start)?start:ids[0],level,mini
 function display(n){
  level=n
  mini?.destroy()
  for(const button of card.querySelectorAll('.floors button')){
   const chosen=button.dataset.act==='viewfloor:'+n
   button.classList.toggle('chosen',chosen)
   button.setAttribute('aria-pressed',chosen)
  }
  mini=renderMap(card.querySelector('.miniMap'),{
   state:{...s,session:{views:{}}},floor:floorByNumber(n),mode:'preview',
   groups:new Map(),otherPins:ids,highlight:current,onSave:()=>{},
   choose:([id])=>{if(ids.includes(id))go(id,true)}
  })
 }
 function go(id,tapped=false){
  const animated=level===floorAt(id),again=current===id
  current=id
  if(!animated)display(floorAt(id))
  mini.setPins({highlight:id})
  mini.fly(id,tapped&&again?Math.min(8,mini.targetZoom()*1.6):2,animated)
 }
 card.onclick=e=>{
  const action=e.target.closest('button')?.dataset.act
  if(!action||action==='pick')return
  e.stopPropagation()
  const [cmd,n]=action.split(':')
  if(cmd==='viewfloor'){
   current=ids.find(id=>floorAt(id)===+n)
   display(+n)
  }else if(cmd==='cyclepin')go(nextSpot(ids,current))
  else mini.adjust({minifull:0,miniin:1.6,miniout:1/1.6}[cmd])
 }
 display(floorAt(current))
 host.disposeMap=()=>{mini.destroy();host.disposeMap=null}
}

function saveItem(i,f){
  const literal=f.name.trim()===i.name
  const p=product(i.pid)||(literal?null:match(s.products,f.name))
  const name=p?.name||f.name.trim()
  if(!name)return toast('商品名を入力してください')
  if(s.list.some(x=>x.id!==i.id&&same(x,{pid:p?.id,name})))return toast('すでに追加されています')
  Object.assign(i,{pid:p?.id||'',name,qty:f.qty.trim(),unit:f.unit.trim(),memo:f.memo.trim()})
  if(p&&i.unit&&i.unit!==p.unit)update(s.products,{...p,unit:i.unit})
  refresh(1)
}
function history(){
 tab='history';render()
}
function historyResults(){
 return s.history.map(h=>{
 const rows=h.items.filter(i=>norm(date(h.date)).includes(norm(historyQuery))||norm(i.name).includes(norm(historyQuery))||terms(product(i.pid)||{name:i.name}).some(t=>t.includes(norm(historyQuery))))
 return rows.length?group(date(h.date),rows.map(i=>'<div class="option">'+details(i.name,[amount(i),i.memo].filter(Boolean).join('　'))+
 (zoneOf(i)?'<small>'+esc(zoneOf(i).where)+'</small>':btn('fromhistory:'+h.id+':'+i.id,'位置登録','MapPin','small'))+'</div>').join('')):''
 }).join('')||empty('該当する購入履歴はありません','History')
}
function start(){
 const b=session()
 if(!b.active){
  b.floor=sections().find(f=>s.list.some(i=>i.status==='todo'&&zoneOf(i)?.s.f===f.n))?.n||1
  b.active=true;b.scroll=0;b.selected=''
 }
 shelfFilter=null;tab='shopping';editor=false;picker=null;expanded.clear();refresh()
}
function toggle(i,status){
 i.status=status|| (i.status==='done'?'todo':'done')
 if(i.id===session().selected)session().selected=''
 refresh(1)
}
function complete(){
 const taken=s.list.filter(i=>i.status==='done').length
 confirmAction('買い物を終了しますか？',!taken?'購入履歴には記録せず、全商品を未取得でリストに残します。':taken+'品を購入履歴に記録し、未取得・見送りの'+(s.list.length-taken)+'品を次回のリストに残します。','買い物を終了',()=>{
 shelfFilter=null;finish(s);tab='list';refresh(1);toast('買い物を終了しました')
 })
}
let productFilter='all',catalogScroll=0,readingQueue=[],advanceReading=false
function catalog(){
 const filter=btn('filters','絞り込み','SlidersHorizontal','square','aria-pressed="'+(productFilter!=='all')+'"')
 return '<div class="page catalog">'+tabTitle('商品',square('newproduct','商品を登録','Plus'))+
  '<div class="catalogSearch">'+qbox(productQuery)+filter+'</div><div id="activeFilter"></div>'+
  '<div class="scroll" id="results"></div></div>'
}
function showFilters(){
 const rows=live(s.products)
 const options=Object.entries(productFilters).map(([key,[label,matches]])=>{
  const count=rows.filter(matches).length
  return '<button type="button" class="menu filterOption" data-act="filter:'+key+'" aria-pressed="'+(productFilter===key)+'">'+
   '<span class="grow">'+label+'</span><small>'+count+'品</small>'+(productFilter===key?icon('Check'):'')+'</button>'
 }).join('')
 modal('商品の絞り込み',options,null,'#filterTitle','<h2 id="filterTitle" tabindex="-1">商品の絞り込み</h2>'+square('close','閉じる','X'))
}
function catalogResults(){
 const rows=catalogEntries(s.products,productQuery,productFilter),query=productQuery.trim()
 const filtered=productFilter!=='all'
 $('#activeFilter').innerHTML=filtered?'<button type="button" data-act="filter:all" aria-label="絞り込みを解除">'+
  productFilters[productFilter][0]+'　'+rows.length+'品'+icon('X',16)+'</button>':''
 const ids=new Set(s.list.map(i=>i.pid)),names=new Set(s.list.map(i=>norm(i.name)))
 let last='',html=''
 for(const {p,section} of rows){
  if(!query&&section!==last){html+='<h3>'+section+'</h3>';last=section}
  const added=ids.has(p.id)||names.has(norm(p.name))
  html+='<div class="option">'+btn('product:'+p.id,p.name,null,'grow')+
   square('show:'+p.id,p.name+(p.loc?'の場所':'の場所を登録'),p.loc?'MapPin':'MapPinOff')+
   btn('put:'+p.id,p.name+(added?'は追加済み':'をリストに追加'),added?'Check':'Plus','square',added?'disabled':'')+'</div>'
 }
 if(!html){
  html=empty(query?'一致する商品はありません':filtered?'該当する商品はありません':'商品はまだありません','Boxes')
  if(!filtered)html+=btn('newproduct',query?'「'+query+'」を商品として登録':'商品を登録','Plus','wide line')
 }
 const results=$('#results')
 results.innerHTML=html
 results.scrollTop=catalogScroll
}
function bindCatalog(){
 catalogResults()
 $('#query').oninput=e=>{
  productQuery=e.target.value;catalogScroll=0;catalogResults()
 }
}

let detailReturn
let productDraft,continuous=false,returnItem,batchZone=''
function cyclePlaces(i){
 const ids=places(product(i.pid)),b=session()
 if(!ids.length)return
 const origin=b.selected===i.id&&ids.includes(b.spot)?b.spot:
  shelfFilter?.locations.find(k=>ids.includes(k))||ids[0]
 locate(i,nextSpot(ids,origin))
}
function editProduct(p={},source=null,again=false,queue=[]){
 readingQueue=queue;advanceReading=false
 productDraft={id:uid(),name:'',ruby:'',aka:'',unit:'',loc:'',...p}
 returnItem=source;continuous=again;batchZone=again?p.loc:'';productForm(!product(p.id)&&!productDraft.name,!!queue.length)
}
function readProduct(){
 const f=new FormData(sheet.querySelector('form'))
 if(f.has('reviewed'))productDraft.lost=''
 for(const key of ['name','ruby','aka','unit'])productDraft[key]=String(f.get(key)).trim()
}
function productForm(focusName=false,focusReading=false){
 const p=productDraft,existing=product(p.id)
 const fixedName=detailReturn&&existing
 const batch=readingQueue[0]===p.id
 const next=batch&&readingQueue.length>1
 const header=batch?'<h2>商品を編集</h2>'+
  btn(next?'nextReading':'saveReading',next?'保存して次へ':'保存',null,'readingAction')+square('close','閉じる','X'):null
 const review=p.lost?'<label class="reviewLocation"><input name="reviewed" type="checkbox">以前の場所を確認済みにする<br>旧 '+esc(p.lost)+'</label>':''
 ime=''
 modal(existing?'商品を編集':continuous?'連続登録':'商品を登録',
 (continuous?info('同じ区画に続けて登録します。'):'')+
 (fixedName?'<h2 class="productTitle" id="editProductName" tabindex="-1">'+esc(p.name)+'</h2><input type="hidden" name="name" value="'+esc(p.name)+'">':
  input('商品名','name',p.name,'required maxlength="100"')+'<div id="match"></div>')+
 input('よみ（任意）','ruby',p.ruby)+'<div id="ime"></div>'+input('別名（任意）','aka',p.aka,'placeholder="複数の場合は「、」で区切る"')+
 input('単位（任意）','unit',p.unit)+review+locationFields(p,true)+submit(continuous?'登録して次へ':detailReturn?'商品を保存して詳細に戻る':'保存')+
 (existing&&!detailReturn?btn('delproduct:'+p.id,'商品を削除','Trash2','wide danger'):''),
 ()=>{
 readProduct()
 if(advanceReading&&!readingOf(p)){
  advanceReading=false;toast('よみを入力してください');sheet.querySelector('[name=ruby]').focus();return
 }
 if(!p.name)return toast('商品名を入力してください')
 const duplicate=duplicateOf(s.products,p)
 if(duplicate)return modal('登録済みの名前です',info(duplicate.name+'　'+locationText(duplicate))+
 (p.loc&&duplicate.loc&&!places(duplicate).includes(p.loc)?
  btn('attach:'+duplicate.id,'この売り場にも追加','Plus','wide primary')+
  btn('reuse:'+duplicate.id,'メインの場所を変更',null,'wide'):
  btn('reuse:'+duplicate.id,'登録済みの商品を使う',null,'wide primary'))+btn('resume','入力に戻る',null,'wide')+
 (norm(duplicate.name)!==norm(p.name)?btn('forceproduct','別の商品として登録',null,'wide'):''))
 commitProduct()
 },fixedName?'#editProductName':focusName?'[name=name]':batch&&focusReading?'[name=ruby]':null,header)
 mountLocations(p)
 if(fixedName)return
 const el=sheet.querySelector('[name=name]')
 el.oninput=()=>{
 const d=match(live(s.products).filter(v=>v.id!==p.id),el.value)
 $('#match').textContent=d?'登録済み候補　'+d.name:''
 }
 el.oncompositionstart=()=>{ime='';$('#ime').innerHTML=''}
 el.oncompositionupdate=e=>{if(/^[ぁ-ゖー]+$/.test(e.data))ime=e.data}
 el.oncompositionend=()=>{if(ime&&ime!==el.value&&!sheet.querySelector('[name=ruby]').value)$('#ime').innerHTML=btn('ime','候補「'+ime+'」をよみに使う',null,'wide small')}
}
function commitProduct(){
 const p=productDraft
 if(returnItem&&s.list.includes(returnItem)&&s.list.some(i=>i!==returnItem&&same(i,{pid:p.id,name:p.name})))return toast('リストに同じ商品があります')
 update(s.products,p)
 for(const i of [...s.list,...s.sets.flatMap(a=>a.items)]){
  if(i.pid===p.id||i===returnItem||(!i.pid&&norm(i.name)===norm(p.name))){i.pid=p.id;i.name=p.name}
 }
 if(returnItem)returnItem.pid=p.id
 if(advanceReading&&readingQueue[0]===p.id){
  const pending=new Set(live(s.products).filter(p=>!readingOf(p)).map(p=>p.id))
  const remaining=readingQueue.slice(1).filter(id=>pending.has(id))
  if(remaining.length){
   persist(1)
   catalogResults()
   editProduct(product(remaining[0]),null,false,remaining)
   return
  }
 }
 refresh(1)
 if(detailReturn){
  if(detailReturn.draft.unit===returnItem.unit)detailReturn.draft.unit=p.unit
  return resumeDetail()
 }
 if(continuous)editProduct({loc:batchZone||p.loc},null,true)
 else toast('商品を保存しました')
}
function resumeDetail(){
 const {draft,scroll}=detailReturn
 detailReturn=null
 if(tab==='list')$('#mainScroll').scrollTop=scroll
 itemDetail(returnItem,draft)
}
function register(i){
 let name=i.name
 if(tab==='list'||active()){
  if(!s.shop)return toast('先に「設定」で店舗データを読み込んでください')
  const draft=Object.fromEntries(new FormData(sheet.querySelector('form')))
  name=(draft.name??i.name).trim()
  if(!name)return toast('商品名を入力してください')
  detailReturn={draft,scroll:$('#mainScroll')?.scrollTop||0}
 }
 const p=product(i.pid)||match(s.products,name)
 editProduct(p||{name,unit:i.unit},i)
 if(s.shop&&!p?.loc)beginPicker()
}
// The editor owns a temporary ordered list. Done applies it to the product
// draft only. The database is updated by the existing product Save action.
function beginPicker(){
 readProduct()
 if(!s.shop)return toast('先に「設定」で店舗データを読み込んでください')
 const ids=places(productDraft)
 picker={back:tab,ids,floor:floorAt(ids[0])??currentFloor().n,views:{},scroll:sheet.scrollTop,
  adding:!ids.length,selected:'',candidate:'',tags:s.prefs.tags}
 editor=false;tab='map'
 close();render()
}
function endPicker(apply){
 const {back,ids,scroll}=picker
 if(apply){
  productDraft=withPlaces(productDraft,ids)
  if(ids.length&&productDraft.lost)productDraft.lost=''
  if(continuous)batchZone=productDraft.loc
 }
 tab=back;picker=null;render();productForm()
 sheet.scrollTop=scroll
}
function pickerPage(){
 const {floor,ids,tags}=picker
 return '<div class="page mapPage locationEditor"><header>'+btn('cancelpick','キャンセル')+
  '<h2>陳列場所の編集</h2>'+btn('donepick','完了')+'</header>'+
  '<div class="floors">'+sections().reverse().map(f=>{
   const count=ids.filter(id=>floorAt(id)===f.n).length
   return btn('floor:'+f.n,f.n+'F'+(count?'　'+count+'か所':''),null,floor===f.n?'chosen':'')
  }).join('')+'</div>'+
  '<div class="mapregion"><div id="map"></div><div class="maptools">'+
  square('full','階全体を表示','Maximize')+square('in','拡大','Plus')+square('out','縮小','Minus')+
  btn('picktags','ジャンル','Tags','modeButton','aria-pressed="'+tags+'"')+'</div></div>'+
  '<div class="locationTray" aria-live="polite"></div></div>'
}
function bindPicker(){
 const t=picker
 map=renderMap($('#map'),{mode:'picker',state:{...s,session:{views:t.views}},floor:floorByNumber(t.floor),
  groups:new Map(),choose:pickZone,onSave:()=>{}})
 updatePicker()
}
function updatePicker(){
 const {ids,selected,candidate,adding,tags}=picker
 const area=z.get(candidate||selected),main=selected===ids[0]
 const dismiss=square('clearpin','選択を解除','X')
 const name=area?area.part.tags||area.where:productDraft.name||'陳列場所'
 const note=adding?(candidate?'追加先':'追加する区画をタップ'):selected?(main?'メイン':'サブ'):''
 const title='<div class="trayTitle">'+(note?'<small>'+note+'</small>':'')+'<b>'+esc(name)+'</b>'+
  (adding||selected?dismiss:ids.length>1?btn('nextpin','ほか'+(ids.length-1)+'か所','RefreshCw','cyclePin'):'')+'</div>'
 let actions=btn('addpin','売り場を追加','Plus','primary wide')
 if(adding)actions=btn('confirmpin','ここに追加','Plus','primary wide',candidate?'':'disabled')
 else if(selected)actions=(main?'':btn('promotepin','メインにする'))+btn('removepin','この場所を外す',null,'danger')
 $('.locationTray').innerHTML=title+'<div class="trayActions">'+actions+'</div>'
 $('[data-act=donepick]').disabled=!!candidate
 $('[data-act=picktags]').setAttribute('aria-pressed',tags)
 $('#map').classList.toggle('addingPin',adding)
 map.setPins({otherPins:ids,highlight:selected||picker.current||undefined,candidate,tags})
}
function pickZone([id],zoom){
 const t=picker
 if(!id){t.selected=t.candidate='';updatePicker();return}
 if(t.adding){
  if(t.ids.includes(id)){t.candidate='';updatePicker();return toast('この場所は登録済みです')}
  t.candidate=id
  updatePicker()
  map.fly(id,Math.max(zoom,3),true)
 }else if(t.ids.includes(id)){
  const repeat=t.selected===id
  t.current=t.selected=id;updatePicker()
  map.fly(id,repeat?Math.min(16,zoom*1.6):Math.max(1.6,zoom),true)
 }else{t.selected='';updatePicker()}
}
function pickerAction(cmd,id){
 const t=picker
 switch(cmd){
 case 'cancelpick':return endPicker(false)
 case 'donepick':if(!t.candidate)endPicker(true);return
 case 'floor':t.floor=+id;t.current=t.ids.find(k=>floorAt(k)===t.floor);t.selected=t.candidate='';render();return
 case 'in':return map.adjust(1.6)
 case 'out':return map.adjust(.625)
 case 'full':return map.adjust(0)
 case 'picktags':t.tags=!t.tags;break
 case 'addpin':t.adding=true;break
 case 'clearpin':t.adding=false;t.selected=t.candidate='';break
 case 'nextpin':{
  const next=nextSpot(t.ids,t.current||t.ids[0])
  t.current=next;t.floor=floorAt(next);render();map.fly(next,1.6,false);return
 }
 case 'confirmpin':
  if(!t.candidate||t.ids.includes(t.candidate))return
  t.ids.push(t.candidate);t.current=t.candidate; t.adding=false;t.candidate='';render();return
 case 'promotepin':
  if(!t.selected)return
  t.ids=[t.selected,...t.ids.filter(k=>k!==t.selected)]
  t.selected=t.current='';render();return
 case 'removepin':
  t.ids=t.ids.filter(k=>k!==t.selected)
  t.selected=t.current='';render();return
 default:return
 }
 updatePicker()
}

function setList(){
 const sets=live(s.sets)
 modal('セット',btn('newset','セットを作成','Plus','wide line')+(sets.length?sets.map(a=>
 '<div class="option"><button class="grow" data-act="useset:'+a.id+'">'+icon('CookingPot')+details(a.name,a.items.length+'品')+'</button>'+square('editset:'+a.id,'セットを編集','Pencil')+'</div>').join(''):empty('レシピの材料をまとめて登録できます','CookingPot')))
}
function setForm(){
 const a=setDraft
 modal('セットを編集',input('セット名','name',a.name,'required placeholder="例　カレー"')+
 a.items.map(i=>row('setitem:'+i.id,i.name,'Pencil',amount(i))).join('')+
 btn('setmore','材料を追加','Plus','line wide')+submit('セットを保存')+
 (idIn(s.sets,a.id)?btn('delset:'+a.id,'セットを削除','Trash2','wide danger'):''),
 f=>{
 if(!a.items.length||!f.name.trim())return toast('セット名と材料を入力してください')
 update(s.sets,{...a,name:f.name.trim()});refresh(1);setList()
 })
 sheet.querySelector('[name=name]').oninput=e=>a.name=e.target.value
}
function moreMaterial(){
 modal('材料を追加',qbox('','品目を入力')+submit('入力した材料を追加')+'<div id="results"></div>'+btn('setback','編集に戻る',null,'wide'),()=>{
  const name=$('#query').value.trim()
  if(exactMatches(s.products,name).length>1)return toast(chooseName)
  if(name)material(item(name,match(s.products,name)))
 },'#query')
 const show=()=>$('#results').innerHTML=resultRows(search($('#query').value),'set')
 $('#query').oninput=show;show()
}
function material(i){
 if(setDraft.items.some(x=>x.id!==i.id&&same(i,x)))return toast('この材料は追加済みです')
 const found=idIn(setDraft.items,i.id)
 modal(i.name,amountFields(i)+submit('決定')+(found?btn('setremove:'+i.id,'材料から外す',null,'danger wide'):''),f=>{
 Object.assign(i,f);if(!found)setDraft.items.push(i);setForm()
 })
}
const checkRows=(rows,share=false)=>'<div class="inline">'+btn('all','全選択')+btn('none','全解除')+'</div>'+rows.map(i=>{
 const added=!share&&s.list.some(x=>same(i,x))
 return '<label class="option"><input type="checkbox" name="'+i.id+'" '+(added?'disabled':share&&i.status==='todo'?'checked':'')+'>'+details(i.name,[amount(i),i.memo].filter(Boolean).join('　'))+(added?'<small>追加済み</small>':'')+'</label>'
}).join('')
function useSet(a){
 modal(a.name,checkRows(a.items)+submit('選んだ材料をリストに追加'),f=>{
 let count=0
 for(const i of a.items.filter(x=>f[x.id])){
 const p=product(i.pid)||match(s.products,i.name)
 if(add({...i,...item(i.name,p),qty:i.qty,unit:i.unit,memo:i.memo}))count++
 }
 if(!count)return toast('追加する材料を選んでください')
 refresh(count);toast(count+'品を追加しました')
 })
}
function floorTabs(){
 return '<div class="floors">'+sections().reverse().map(f=>{
 const count=editor?0:pending(s.list.filter(i=>zoneOf(i)?.s.f===f.n))
 return btn('floor:'+f.n,f.n+'F'+(count?'　'+count+'品':''),null,f.n===currentFloor().n?'chosen':'')
 }).join('')+'</div>'
}
// A marker captures the pending rows when tapped. Keep these rows in place
// while the shopper checks them, including items with a different main shelf.
let shelfFilter=null
function showAllRows(){
 if(!shelfFilter)return
 session().scroll=shelfFilter.before
 shelfFilter=null
}
// Keep finding a shelf independent of checking off groceries.
let genres=[]
const newGuide=()=>({open:false,query:'',scroll:0,name:'',zone:''})
const inGuide=()=>!!(s.shop&&session().genre&&session().guide?.open)
// Only the highlighted section is a destination. Other matches for the
// same genre are hints, including when a genre spans more than one floor.
function lookingFor(){
 const b=session(),i=getItem(b.selected)
 return active()&&s.shop&&b.genre&&i&&!zoneOf(i)?i:null
}
function destination(){
 const b=session(),a=z.get(b.guide?.zone)
 return lookingFor()&&a?.s.f===b.floor?a:null
}
function tripHeader(){
 return '<header class="tripTitle"><h2>買い物中　残り'+pending()+'品</h2>'+btn('finish','終了',null,'small')+'</header>'
}
function saveHere(){
 const i=lookingFor(),a=destination()
 if(!i||!a)return
 const linked=product(i.pid),hits=exactMatches(s.products,i.name)
 // A linked product with no shelf already has a known identity.
 if(linked)return assignHere(i,a,linked)
 if(!hits.length)return assignHere(i,a)
 const sameName=hits.some(p=>norm(p.name)===norm(i.name))
 if(hits.length===1&&sameName&&!hits[0].loc)return assignHere(i,a,hits[0])
 const choices=hits.map(p=>{
  const here=places(p).includes(a.part.id)
  const label=here?'この商品を使う':p.loc?'サブの売り場に追加':'ここに登録'
  return '<div class="placeChoice" tabindex="-1">'+details(p.name,here?'この区画に登録済み':p.loc?'メインの売り場はそのまま残ります':'場所未登録')+
   btn('linkHere:'+p.id,label,null,'line wide')+'</div>'
 }).join('')
 modal('登録する商品を確認',choices+(!sameName?btn('newHere','「'+i.name+'」を別商品として登録',null,'wide'):'')+
  btn('close','キャンセル',null,'wide'),null,'.placeChoice')
}
function assignHere(i,a,p){
 if(!i||!a||i!==lookingFor()||a!==destination())return
 const b=session(),zone=a.part.id
 const previous={guide:clone(b.guide),scroll:b.scroll,panel:b.panel}
 const change=registerSection(s,i,zone,p)
 if(!change)return toast('リストに同じ商品があります')
 const {id,rev}=change
 close()
 delete b.guide
 b.genre=false;b.spot=zone;b.selected=i.id
 if(!b.panel)b.panel=1
 if(p?.loc&&floorAt(p.loc)!==b.floor)expanded.add(floorAt(p.loc))
 mapHint={id:zone,zoom:Math.max(1.6,Math.min(4,map.targetZoom())),animate:false}
 render()
 const rows=$('#shoppingRows')
 rows.querySelector('.current')?.scrollIntoView({block:'nearest'})
 b.scroll=Math.max(0,rows.scrollTop)
 persist(1)
 toast(change.added?'売り場を登録しました':'登録済みの商品を使いました',5000)
 const note=$('#toast'),undo=document.createElement('button')
 undo.type='button';undo.textContent='元に戻す'
 note.append(undo)
 undo.onclick=()=>{
  // Only reverse this operation, never replace the user's whole list.
  if(!note.classList.contains('visible')||!active()||session()!==b||getItem(i.id)!==i||i.pid!==id||product(id)?.rev!==rev)return
  change.undo()
  Object.assign(b,{genre:true,guide:previous.guide,selected:i.id,spot:'',panel:previous.panel,scroll:previous.scroll})
  mapHint={id:zone,zoom:map.targetZoom(),animate:false}
  refresh(1)
  toast('登録前に戻しました')
 }
}
function guideTabs(){
 const open=inGuide()
 return '<div class="guideTabs">'+btn('listPanel','買い物リスト',null,'','aria-pressed="'+!open+'"')+
  btn('genrePanel','ジャンル一覧',null,'','aria-pressed="'+open+'"')+'</div>'
}
function switchGuide(open){
 const b=session()
 if(open===inGuide()){
  if(!b.panel){map.holdScale();snapPanel(1)}
  return
 }
 if(open){
  showAllRows()
  if(!b.genre){b.genre=true;b.spot='';b.selected=''}
  b.guide??=newGuide()
  if(!b.panel)b.panel=1
 }
 b.guide.open=open
 refresh()
}
function registrationRow(){
 const i=lookingFor()
 if(!i)return ''
 return '<div class="registerRow">'+icon('Search',17)+'<span class="guideSubject">'+esc(i.name)+'</span>'+
  btn('saveHere','ここに登録',null,'registerSpot',destination()?'':'disabled')+'</div>'
}
function guideRows(){
 const g=panelState().guide
 // A section without a directory entry must still expose its products.
 if(browsing()&&g.zone&&!g.name&&!g.query){
  return '<div class="genreRow untaggedRow"><span class="grow">ジャンル未登録</span>'+btn('guideProducts','商品を見る',null,'guideProducts')+'</div>'+directoryRows()
 }
 return directoryRows()
}
function directoryRows(){
 const state=panelState(),g=state.guide,term=norm(g.query)
 if(!genres.length)return info('ジャンルはまだありません。マップの「編集」で区画にジャンルを登録できます。')
 return genres.map(({name,ids,floors,terms},index)=>{
  if(term&&![...terms].some(t=>t.includes(term)))return ''
  const pos=name===g.name?ids.indexOf(g.zone):-1
  const next=pos>=0&&ids.length>1
  const floorText=next?state.floor+'F':[...floors].map(n=>n+'F').join('・')
  const count=ids.length>1&&!next?'　'+ids.length+'か所':''
  return '<div class="genreRow'+(pos>=0?' chosen':'')+'"><button type="button" data-act="findGenre:'+index+'" aria-pressed="'+(pos>=0)+'">'+
   '<span class="grow">'+esc(name)+'</span><small>'+floorText+count+'</small></button>'+
   (next?'<button class="nextSpot" data-act="nextSpot:'+index+'" aria-label="'+esc(name)+'の次の売り場">'+(pos+1)+' / '+ids.length+'　次へ'+icon('ChevronRight',15)+'</button>':'')+
   (browsing()&&pos>=0?btn('guideProducts','商品を見る',null,'guideProducts'):'')+'</div>'
 }).join('')||info('該当するジャンルがありません')
}
function guidePanel(){
 const state=panelState(),g=state.guide
 const head=browsing()?'<b>ジャンル一覧</b>'+btn('guideHeight',state.panel?'最小化':'一覧を開く',null,'small'):guideTabs()
 return '<div class="panel guidePanel h'+state.panel+'"><div class="panelGrip">'+
  '<button class="handle" aria-label="一覧の高さを変更" data-act="panel"><i></i></button>'+
  '<div class="shoppinghead">'+head+'</div>'+registrationRow()+'</div>'+
  (genres.length?'<label class="search">'+icon('Search',18)+'<input type="search" maxlength="300" id="guideQuery" autocomplete="off" enterkeyhint="search" placeholder="ジャンル名・別名で検索" value="'+esc(g.query)+'"></label>':'')+
  '<div class="scroll" id="guideRows">'+guideRows()+'</div></div>'
}
function showChosenGenre(){
 const rows=$('#guideRows'),row=rows?.querySelector('.chosen,.untaggedRow')
 if(!row||!rows.clientHeight)return
 const box=rows.getBoundingClientRect(),r=row.getBoundingClientRect()
 if(r.top<box.top)rows.scrollTop+=r.top-box.top
 else if(r.bottom>box.bottom)rows.scrollTop+=Math.min(r.top-box.top,r.bottom-box.bottom)
}
function bindGuide(){
 const rows=$('#guideRows'),query=$('#guideQuery'),state=panelState(),g=state.guide
 rows.scrollTop=g.scroll
 rows.onscroll=()=>{
  if(!rows.isConnected||state.panel===0)return
  g.scroll=Math.max(0,rows.scrollTop)
  if(active())saveView()
 }
 // Follow the selected section when returning from products or resizing.
 const observer=new ResizeObserver(()=>{
  if(!rows.isConnected||!rows.clientHeight||document.activeElement===query)return
  showChosenGenre()
 })
 observer.observe(rows)
 root.disposeGuide=()=>observer.disconnect()
 if(query){
  // Avoid blur moving the target between mousedown and click.
  rows.onmousedown=e=>{if(document.activeElement===query&&e.target.closest('button'))e.preventDefault()}
  query.oninput=()=>{
   g.query=query.value;g.scroll=0
   rows.innerHTML=guideRows();rows.scrollTop=0
   if(active())saveView()
  }
  query.onkeydown=e=>{
   if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();query.blur()}
  }
 }
 bindGrip()
}
function selectedGenre(g){
 return genres.find(t=>t.name===g.name&&t.ids.includes(g.zone))
}
function genreFromMap(id){
 const b=panelState(),g=b.guide
 g.zone=id||''
 g.fromMap=!!id
 const matches=genres.filter(t=>t.ids.includes(g.zone))
 const term=norm(g.query),filtered=matches.filter(t=>[...t.terms].some(v=>v.includes(term)))
 const candidates=filtered.length?filtered:matches
 const group=candidates.find(t=>t.name===g.name)||candidates[0]
 g.name=group?.name||''
 if(id&&term&&!filtered.length){g.query='';g.scroll=0}
 const button=$('.registerSpot')
 if(button)button.disabled=!destination()
 const rows=$('#guideRows')
 if(rows){
  const query=$('#guideQuery')
  if(query&&query.value!==g.query)query.value=g.query
  const top=rows.scrollTop
  rows.innerHTML=guideRows()
  rows.scrollTop=top
  if(id)showChosenGenre()
 }
 if(active())saveView()
 return group?.ids||[]
}
function findGenre(index,next){
 const group=genres[index]
 if(!group)return
 const b=panelState(),g=b.guide,{ids,name}=group
 const pos=g.name===name?ids.indexOf(g.zone):-1
 const id=pos<0?(ids.find(k=>z.get(k).s.f===b.floor)||ids[0]):ids[(pos+Number(next))%ids.length]
 const floor=z.get(id).s.f,sameFloor=floor===b.floor
 const repeat=pos>=0&&!next&&sameFloor
 const zoom=repeat?Math.min(16,map.targetZoom()*1.6):1.6
 g.zone=id;g.name=name;g.fromMap=false
 g.scroll=Math.max(0,$('#guideRows').scrollTop)
 if(!sameFloor){
  if(active()&&b.floor)expanded.add(b.floor)
  b.floor=floor
 }
 mapHint={id,zoom,animate:sameFloor}
 if(browsing())render();else refresh()
 showChosenGenre()
}
function shoppingPanel(){
 const b=session()
 if(inGuide())return guidePanel()
 let head=s.shop?guideTabs():'<b>買い物リスト</b>',rows
 if(shelfFilter){
  const {ids,locations}=shelfFilter
  const matches=ids.map(getItem).filter(i=>i&&places(product(i.pid)).some(k=>locations.includes(k)))
  if(matches.length){
   head='<b>'+esc(shelfName(locations[0]))+'<small>残り '+pending(matches)+'品</small></b>'+btn('unfilter','全件表示',null,'allRows')
   rows=matches.map(itemRow).join('')
  }else showAllRows()
 }
 if(!shelfFilter)head+=square('sort','取得済みと見送りを下へ移動','ArrowUpDown')+square('quickadd','商品追加','Plus')
 return '<div class="panel h'+b.panel+'"><div class="panelGrip">'+
  (s.shop?'<button class="handle" aria-label="リストの高さを変更" data-act="panel"><i></i></button>':'')+
  '<div class="shoppinghead">'+head+'</div>'+registrationRow()+'</div><div class="scroll" id="shoppingRows">'+(rows??listGroups())+'</div></div>'
}
function filterMarker(ids,zoom){
 const matches=s.list.filter(i=>i.status==='todo'&&places(product(i.pid)).some(k=>ids.includes(k)))
 if(!matches.length)return
 const b=session()
 // Compare the actual zones and items, not the number painted on the map.
 // When a cluster splits or the pending items change, refresh the filter first.
 if(shelfFilter&&!b.selected&&b.panel!==0&&
    ids.length===shelfFilter.locations.length&&ids.every((id,n)=>id===shelfFilter.locations[n])&&
    matches.length===shelfFilter.ids.length&&matches.every((i,n)=>i.id===shelfFilter.ids[n])){
  map.fly(ids[0],Math.max(zoom,Math.min(4,zoom*1.6)),true)
  return
 }
 shelfFilter={ids:matches.map(i=>i.id),locations:ids,before:shelfFilter?.before??b.scroll}
 b.selected='';b.spot='';b.scroll=0
 if(b.panel===0)b.panel=1
 refresh()
}
function shopMode(genre,i){
 showAllRows()
 const b=session()
 if(!genre||i&&i.id!==b.selected)delete b.guide
 b.genre=genre;b.selected=i?.id||'';b.spot=''
 refresh()
 if(genre&&!i&&!s.shelves.some(sh=>sh.f===b.floor&&sh.faces.some(f=>f.parts.some(p=>p.tags)))){
  toast('この階にはまだジャンルが登録されていません')
 }
}
function panelStops(){
 const height=$('.mapPage').clientHeight
 const middle=Math.max(95,height*.4,editor?Math.min(354,height-340):0)
 return [$('.registerRow')?110:64,middle,Math.max(120,Math.min(height*.7,height-260))]
}
// Browsing a shelf is temporary. Keep its camera and panel out of the trip and backups.
function newBrowse(){
 return {mode:s.list.length?'list':'genre',floor:currentFloor()?.n,views:{},ids:[],panel:1,scroll:0,guide:newGuide()}
}
let browse
const browsing=()=>tab==='map'&&!editor&&!picker
const mapGuide=()=>!!(s.shop&&browsing()&&browse?.mode==='genre'&&!browse.ids.length)
function switchDisplay(mode){
 if(browse.mode===mode)return
 browse.mode=mode
 if(mode==='genre'){
  browse.ids=[];browse.scroll=0
  if(!browse.panel)browse.panel=1
 }
 render()
}
function moveGuideFloor(state,floor){
 const g=state.guide
 g.zone=selectedGenre(g)?.ids.find(k=>z.get(k).s.f===floor)||''
 if(!g.zone){g.name='';g.fromMap=false}
 else mapHint={id:g.zone,zoom:1.6,animate:false}
}
function browseFloor(floor){
 if(browse.floor===floor)return
 if(browse.mode==='genre')moveGuideFloor(browse,floor)
 else{browse.guide.zone='';browse.guide.name=''}
 browse.floor=floor;browse.ids=[];browse.scroll=0
 render()
}
const tabTitle=(title,actions='')=>'<header class="tabTitle"><h2>'+title+'</h2>'+actions+'</header>'
function browseModes(){
 return '<div role="group" aria-label="マップの表示" class="segments browseModes">'+
  [['list','リスト'],['genre','ジャンル'],['plain','なし']].map(([key,label])=>{
   const on=browse.mode===key
   return btn('display:'+key,label,null,on?'chosen':'','aria-pressed="'+on+'"')
  }).join('')+'</div>'
}
// Follow the numbered sections down one face, across the end, then back up
// the opposite face. End shelves have no wraparound to an unrelated rack.
function shelfPath(sh){
 const parts=face=>face.parts.map(p=>p.id)
 if(!sh.double)return sh.faces[0].reverse?parts(sh.faces[0]).reverse():parts(sh.faces[0])
 const [a,b,top,bottom]=sh.faces
 const path=[...parts(top).reverse(),...parts(a),...parts(bottom),...parts(b).reverse()]
 return a.reverse?path.reverse():path
}
function neighbours(area){
 const path=shelfPath(area.s),index=path.indexOf(area.part.id)
 return [path[index-1],path[index+1]]
}
function zoneRows(area){
 const id=area.part.id
 const rows=live(s.products).filter(p=>places(p).includes(id))
 const inList=p=>s.list.some(i=>same(i,{pid:p.id,name:p.name}))
 rows.sort((a,b)=>Number(inList(b))-Number(inList(a))||a.name.localeCompare(b.name,'ja'))
 return rows.map(p=>{
  const added=inList(p)
  return '<div class="zoneRow">'+btn('product:'+p.id,p.name,null,'zoneProduct')+
   btn('put:'+p.id,p.name+(added?'は追加済み':'をリストに追加'),added?'Check':'Plus','square',added?'disabled':'')+'</div>'
 }).join('')
}
function zonePanel(){
 const areas=browse.ids.map(id=>z.get(id))
 const a=areas[0]
 if(!a)return ''
 const multi=areas.length>1
 const title=multi?shelfName(a.part.id)+'　'+areas.length+'区画':a.part.tags||a.where
 const sub=multi?'区画を選んで絞り込み':a.part.tags?a.where:''
 const [prev,next]=multi?[]:neighbours(a)
 const step=(id,dir)=>id?square('neighbour:'+id,dir==='Left'?'前の区画':'次の区画','Chevron'+dir):''
 const back=browse.mode==='genre'?btn('clearzone','一覧へ',null,'toGuide'):square('clearzone','区画を閉じる','X')
 const body=areas.map(area=>{
  const id=area.part.id,rows=zoneRows(area)
  return (multi?btn('onezone:'+id,[area.where,area.part.tags].filter(Boolean).join('　'),'ChevronRight','sectionLink'):'')+
   (area.part.tags.length>11?'<p class="longGenre">'+esc(area.part.tags)+'</p>':'')+
   (rows||'<p class="noProducts">この区画にはまだ商品がありません</p>')+
   btn('continuous:'+id,'この区画に商品を登録','Plus','registerHere')
 }).join('')
 return '<section class="panel zonePanel h'+browse.panel+'" aria-label="区画の商品">'+
  '<div class="panelGrip"><button class="handle" aria-label="一覧の高さを変更" data-act="panel"><i></i></button>'+
  '<div class="shoppinghead">'+step(prev,'Left')+'<div class="zoneName" aria-live="polite"><strong>'+esc(title)+'</strong>'+
  (sub?'<small>'+esc(sub)+'</small>':'')+'</div>'+step(next,'Right')+back+'</div></div>'+
  '<div class="scroll" id="zoneRows">'+body+'</div></section>'
}
function bindZonePanel(direction=0){
 const panel=$('.zonePanel')
 if(!panel)return
 const rows=$('#zoneRows')
 rows.scrollTop=browse.scroll
 rows.onscroll=()=>{if(rows.isConnected)browse.scroll=rows.scrollTop}
 bindGrip()
 if(direction&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  for(const el of [$('.zoneName'),rows])el.animate([{transform:'translateX('+direction*32+'px)',opacity:.4},{transform:'none',opacity:1}],{duration:175,easing:'ease-out'})
 }
}
function inspectZone(ids,zoom=map.targetZoom(),direction=0){
 const old=browse.ids,repeat=ids.length===old.length&&ids.every((id,i)=>id===old[i])
 if(!ids.length&&!old.length)return
 // The directory and its product panel use a single camera and selection.
 if(browse.mode==='genre'&&(!old.length||!ids.length)){
  if(!old.length)browse.guide.scroll=Math.max(0,$('#guideRows').scrollTop)
  map.settle()
  browse.ids=ids;browse.scroll=0
  if(!browse.panel){map.holdScale();browse.panel=1}
  render()
  return
 }
 if(browse.mode==='genre')genreFromMap(ids[0])
 map.holdScale()
 if(!repeat){
  browse.ids=ids;browse.scroll=0
  if(browse.panel===0)browse.panel=1
  $('.zonePanel')?.remove()
  if(ids.length){
   $('.mapPage').insertAdjacentHTML('beforeend',zonePanel())
   bindZonePanel(direction)
  }
  map.setPins({browseIds:ids,related:selectedGenre(browse.guide)?.ids||[]})
 }
 if(ids.length)map.fly(ids[0],repeat?Math.min(16,zoom*1.6):zoom,true)
 else map.redraw()
}
function stepZone(id){
 const a=z.get(browse.ids[0])
 if(a&&id)inspectZone([id],map.targetZoom(),id===neighbours(a)[0]?-1:1)
}
function panelState(){return editor||(browsing()?browse:session())}
function snapPanel(size){
 const panel=$('.panel')
 panelState().panel=size
 const toggle=panel.querySelector('[data-act=guideHeight]')
 if(toggle){
  toggle.textContent=size?'最小化':'一覧を開く'
  toggle.setAttribute('aria-label',toggle.textContent)
 }
 panel.classList.remove('dragging','h0','h1','h2')
 panel.classList.add('h'+size)
 panel.style.removeProperty('height')
 if(active())saveView()
}
function bindGrip(){
 const panel=$('.panel'),grip=$('.panelGrip')
 // Expanding the panel on map pointerup can put a new button under the
 // finger. Ignore the resulting click until a press starts in this panel.
 if(browsing()||lookingFor()){
  let pressed=false
  panel.addEventListener('pointerdown',()=>{pressed=true},true)
  panel.addEventListener('pointercancel',()=>{pressed=false},true)
  panel.addEventListener('click',e=>{
   if(e.detail&&!pressed){e.preventDefault();e.stopPropagation()}
   pressed=false
  },true)
 }
 let gesture,suppress=false
 grip.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  suppress=false
  const tabButton=e.target.closest('.guideTabs button')
  if(!tabButton&&e.target.closest('.shoppinghead button,.registerRow button'))return
  const handle=e.target.closest('.handle')
  const zone=editor?editor.id:browsing()&&browse.ids.length===1?browse.ids[0]:null
  const pair=!handle&&zone?neighbours(z.get(zone)):[]
  const surface=handle||tabButton||grip
  surface.setPointerCapture(e.pointerId)
  gesture={id:e.pointerId,handle,x:e.clientX,y:e.clientY,h:panel.offsetHeight,stops:panelStops(),time:e.timeStamp,pair}
 }
 grip.onpointermove=e=>{
  if(gesture?.id!==e.pointerId)return
  const dy=gesture.y-e.clientY,dx=gesture.x-e.clientX
  if(!suppress){
   if(Math.max(Math.abs(dx),Math.abs(dy))<6)return
   suppress=true
   gesture.horizontal=Math.abs(dx)>Math.abs(dy)
   if(!gesture.horizontal){map.holdScale();panel.classList.add('dragging')}
  }
  if(gesture.horizontal){
   const name=grip.querySelector('.zoneName')
   if(name&&gesture.pair.length)name.style.transform='translateX('+Math.max(-35,Math.min(35,-dx*(gesture.pair[dx>0?1:0] ? .3 : .08)))+'px)'
   return
  }
  panel.style.height=Math.max(gesture.stops[0],Math.min(gesture.stops[2],gesture.h+dy))+'px'
 }
 grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=e=>{
  if(gesture?.id!==e.pointerId)return
  const {x,y,h,time,stops,pair,horizontal,handle}=gesture
  gesture=null
  if(!suppress){
   // A touch immediately after dragging may not generate a synthetic click.
   if(handle&&e.pointerType==='touch'&&e.type==='pointerup'){
    suppress=true
    map.holdScale()
    snapPanel((panelState().panel+1)%3)
   }
   return
  }
  if(horizontal){
   grip.querySelector('.zoneName')?.style.removeProperty('transform')
   const dx=x-e.clientX
   if(e.type==='pointerup'&&Math.abs(dx)>=36&&Math.abs(dx)>Math.abs(y-e.clientY)&&pair.length){
    const id=pair[dx>0?1:0]
    if(id)editor?chooseEdit(id):stepZone(id)
   }
   return
  }
  const dy=y-e.clientY,fast=Math.abs(dy)>36&&Math.abs(dy)>Math.max(1,e.timeStamp-time)*.65
  const nearest=stops.reduce((best,v,n)=>Math.abs(h+dy-v)<Math.abs(h+dy-stops[best])?n:best,0)
  snapPanel(e.type!=='pointerup'?panelState().panel:fast?(dy>0?2:0):nearest)
 }
 grip.addEventListener('click',e=>{
  if(suppress&&e.detail)e.stopPropagation()
  suppress=false
 },true)
}
function mapPage(){
 if(picker)return pickerPage()
 const shopping=active(),b=session(),total=s.list.filter(i=>i.status!=='skip').length
 const title=shopping?tripHeader()+
 '<progress value="'+(total-pending())+'" max="'+(total||1)+'"></progress>':
 editor?editorTitle():tabTitle('マップ',(s.shop?browseModes():'')+
 (s.prefs.edit&&s.shop?btn('editmap','編集',null,'small'):''))
 const head=shopping&&!pending()?'<div class="success">'+icon('Check',18)+'すべての商品を確認しました</div>':''
 genres=(shopping&&b.genre)||(browsing()&&browse.mode==='genre')?genreIndex(s.shelves):[]
 const panel=shopping?shoppingPanel():editor?editorPanel():mapGuide()?guidePanel():zonePanel()
 const modeButton=shopping?btn('togglelabels','ジャンル','Tags','modeButton','aria-pressed="'+!!b.genre+'"'):editor?btn('togglelabels','ジャンル','Tags','modeButton','aria-pressed="'+editor.tags+'"'):''
 const mapHTML=s.shop?floorTabs()+'<div class="mapregion"><div id="map"></div><div class="maptools">'+square('full','全体を表示','Maximize')+square('in','拡大','Plus')+square('out','縮小','Minus')+
 (editor?'':square('compass','回転モード','Compass'))+modeButton+'</div></div>':
 (shopping?info('店舗ファイルを読み込むとマップを表示できます。')+btn('import:store','店舗データを読み込む','Map','line'):block('店舗マップ','店舗ファイルを選ぶと、棚ごとに商品を登録できます。',loadStoreButton()))
 return '<div class="page mapPage '+(editor?'editingShelves':shopping&&!s.shop?'nomap':'')+'">'+title+head+mapHTML+panel+'</div>'
}
function bindMap(){
 if(picker)return bindPicker()
 const explore=browsing()
 if(s.shop){
 const groups=new Map()
 const mode=editor?'editor':active()?(session().genre?'genre':'shopping'):browse.mode
 if(mode==='list'||mode==='shopping')for(const i of s.list){
  if(i.status==='skip')continue
  for(const loc of places(product(i.pid)))groups.set(loc,[...(groups.get(loc)||[]),i])
 }
 const guide=mode==='genre'?(explore?browse.guide:(session().guide??=newGuide())):null
 const selected=active()&&!session().genre?getItem(session().selected):null
 const state=editor?{...s,shelves:editor.shelves,session:{views:editor.views}}:explore?{...s,session:{views:browse.views}}:s
 map=renderMap($('#map'),{state,floor:currentFloor(),groups,edit:!!editor,mode,tags:editor&&editor.tags,
  browseIds:editor?(editor.id?[editor.id]:[]):explore?browse.ids:null,
  choose:explore?inspectZone:editor?([id],zoom)=>chooseEdit(id,zoom):filterMarker,
  onSave:explore||editor?()=>{}:saveView,
  guide,related:guide?selectedGenre(guide)?.ids:[],onGenre:genreFromMap,
  filtered:active()?shelfFilter?.locations:null,
  highlight:selected&&places(product(selected.pid)).includes(session().spot)?session().spot:null,
  otherPins:places(product(selected?.pid))})
 if(mapHint){
  map.fly(mapHint.id,mapHint.zoom,mapHint.animate)
  mapHint=null
 }
 }
 if(editor)return bindEditorPanel()
 if(explore)return mapGuide()?bindGuide():bindZonePanel()
 if(!active())return
 if(inGuide())return bindGuide()
 const rows=$('#shoppingRows')
 rows.scrollTop=shelfFilter?.scroll??session().scroll
 rows.onscroll=()=>{
  if(!rows.isConnected)return
  if(shelfFilter)shelfFilter.scroll=rows.scrollTop
  else{session().scroll=rows.scrollTop;saveView()}
 }
 if(s.shop)bindGrip()
}
let later
function saveView(){clearTimeout(later);later=setTimeout(()=>persist(),250)}
function locate(i,location){
 if(!zoneOf(i))return s.shop?shopMode(true,i):itemDetail(i)
 const b=session(),spots=places(product(i.pid))
 const fromMarker=shelfFilter?.locations.find(k=>spots.includes(k))
 const prior=b.selected===i.id&&spots.includes(b.spot)?b.spot:null
 const id=location||prior||fromMarker||spots[0],a=z.get(id)
 const sameFloor=b.floor===a.s.f
 const zoom=!location&&prior===id&&sameFloor&&!b.genre?Math.min(4,(map.targetZoom()||1)*1.6):1.6
 const leaveFilter=shelfFilter&&!shelfFilter.locations.includes(id)
 if(!sameFloor||leaveFilter)showAllRows()
 if(!sameFloor)b.scroll=0
 mapHint={id,zoom,animate:sameFloor}
 delete b.guide
 b.genre=false;b.selected=i.id;b.spot=id;b.floor=a.s.f
 if(floorAt(spots[0])!==b.floor)expanded.add(floorAt(spots[0]))
 refresh()
 if(!sameFloor||leaveFilter)$('#shoppingRows .current')?.scrollIntoView({block:'nearest'})
}
function compass(){
 modal('マップの向き',info('自動回転は試験機能です。店内の磁気や端末の傾きで方角がずれることがあります。')+
 '<label class="field">回転モード<select name="mode">'+[['fixed','固定'],['smooth','連続自動回転'],['step','90度単位']].map(([v,t])=>'<option value="'+v+'" '+(s.prefs.rotation===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
 input('図の上方向の方位角（北 0°、東 90°）','offset',s.prefs.offset,'type="number" step="any" min="-360" max="360"')+info('実方位は未設定です。自動回転は端末ごとに有効化してください。')+submit('適用'),async f=>{
 stopRotation();s.prefs.rotation='fixed';s.prefs.offset=Number(f.offset)
 if(f.mode!=='fixed')try{
 await enableRotation(f.mode,s.prefs.offset,ok=>{
 if(!ok){s.prefs.rotation='fixed';toast('方角が取得できないため固定表示に戻しました');persist()}
 map?.redraw()
 })
 s.prefs.rotation=f.mode
 }catch(e){map?.redraw();persist();return toast(e.message)}
 refresh()
 })
}

// The entire editing session is a draft, including changes made in the
// detailed shelf form. Only Done creates revisions for family sharing.
function startEditor(id){
 const area=z.get(id)
 const selected=area||z.get(browse?.ids.length===1?browse.ids[0]:mapGuide()?browse.guide.zone:'')
 editor={back:tab,floor:selected?.s.f??currentFloor().n,id:selected?.part.id||'',
  shelves:clone(s.shelves),products:clone(s.products),views:clone(browse?.views||{}),
  panel:1,undo:[],tags:s.prefs.tags,field:null,saving:false}
 tab='map';close();render()
 if(selected)map.fly(editor.id,Math.max(1.6,map.targetZoom()),false)
}
function editorTitle(){
 return '<header class="editorTitle">'+btn('cancelEdit','キャンセル')+
  '<h2>棚の編集</h2><div>'+btn('undoShelf','元に戻す','Undo2','square',editor.undo.length?'':'disabled')+
  btn('endedit','完了')+'</div></header>'
}
function changesIn(key){
 return editor[key].filter((v,i)=>JSON.stringify(v)!==JSON.stringify(s[key][i]))
}
function exitEditor(commit=false){
 const back=editor.back
 close()
 editor=false;tab=back
 if(commit&&browse){browse.ids=[];browse.scroll=0;browse.guide=newGuide()}
 render()
}
function finishEditor(commit){
 if(editor.saving)return
 if(commit){
  const next=clone(s)
  let count=0
  for(const key of ['shelves','products'])for(const row of changesIn(key)){
   update(next[key],row);count++
  }
  next.prefs.tags=editor.tags
  if(count){
   next.dirty+=count
   if(!s.dirty)next.since=Date.now()
  }
  try{validate(pack('backup',next),'backup')}catch{return toast('入力内容と区画の境界を確認してください')}
  editor.saving=true
  root.querySelector('.mapPage').inert=true
  clearTimeout(later)
  // Queue the final snapshot before any later visibility change.
  const previous=s
  s=next
  save(next).then(()=>{
   exitEditor(true)
   if(count)toast('棚の変更を保存しました')
  },()=>{s=previous})
 }else if(changesIn('shelves').length||changesIn('products').length){
  modal('棚の変更を破棄しますか？',info('編集を始めてからの変更がすべて元に戻ります。')+
   btn('discardEdit','変更を破棄',null,'danger wide')+btn('close','編集を続ける',null,'wide'))
 }else exitEditor()
}
function rememberShelf(sh,products=[]){
 const e=editor
 e.undo.push({shelf:clone(sh),id:e.id,products:clone(products)})
 if(e.undo.length>100)e.undo.shift()
 $('[data-act=undoShelf]').disabled=false
}
function undoShelf(){
 const old=editor.undo.pop()
 if(!old)return
 editor.shelves[editor.shelves.findIndex(v=>v.id===old.shelf.id)]=old.shelf
 for(const p of old.products)editor.products[editor.products.findIndex(v=>v.id===p.id)]=p
 editor.field=null;editor.id=old.id;editor.floor=old.shelf.f
 if(!editor.panel)editor.panel=1
 render()
 map.fly(old.id,map.targetZoom(),false)
}
function editorPanel(){
 if(!editor.id)return '<p class="editHint">'+icon('Pencil',17)+'編集する区画をタップ</p>'
 return '<section class="panel sectionEditor h'+editor.panel+'" aria-label="区画の編集">'+
  '<div class="panelGrip"><button type="button" class="handle" data-act="panel" aria-label="高さを変更"><i></i></button><div class="shoppinghead"></div></div>'+
  '<div class="scroll editFields"><div class="faceSwitch"></div><div class="stripWindow"><div class="sectionStrip"></div></div>'+
  '<div class="genreEntry"><label for="zoneTags">ジャンル</label><input id="zoneTags" name="tags" maxlength="300" autocomplete="off" enterkeyhint="next" placeholder="複数は「、」で区切る">'+
  btn('nextGenre','次へ')+'</div>'+
  '<label class="aliasEntry"><span>別名</span><input id="zoneAliases" name="aliases" autocomplete="off" maxlength="300" enterkeyhint="done" placeholder="検索用・任意"></label>'+
  row('shelfTools','区画・商品の調整','SlidersHorizontal')+'</div></section>'
}
function nextPart(){
 const a=z.get(editor.id)
 return a&&neighbours(a)[1]
}
function centerSection(win){
 const el=win.querySelector('.chosen')
 if(el&&win.clientWidth)win.scrollLeft=el.offsetLeft-(win.clientWidth-el.clientWidth)/2
}
function setEditorFields(){
 const {s:sh,face,part}=z.get(editor.id)
 const [prev,next]=neighbours(z.get(editor.id))
 const arrow=(id,dir)=>btn('editpart:'+(id||''),dir==='Left'?'前の区画':'次の区画','Chevron'+dir,'square',id?'':'disabled')
 const ordered=sectionOrder(face)
 const points=shapes(sh).filter(x=>x.face===face)
 const first=points[face.reverse?points.length-1:0].center,last=points[face.reverse?0:points.length-1].center
 const dx=last[0]-first[0],dy=last[1]-first[1]
 const direction=Math.abs(dx)>Math.abs(dy)?(dx>0?'左から':'右から'):(dy>0?'上から':'下から')
 const n=ordered.length
 const title=shelfName(part.id)+(sh.double?'　'+face.name:'')+(n>1?'　'+(ordered.indexOf(part)+1)+' / '+n:'')
 $('.sectionEditor .shoppinghead').innerHTML=arrow(prev,'Left')+
  '<div class="zoneName" aria-live="polite"><strong>'+esc(title)+'</strong>'+(n>1?'<small>'+direction+'1番</small>':'')+'</div>'+
  arrow(next,'Right')+square('unselectShelf','区画を閉じる','X')
 const selector=$('.faceSwitch')
 selector.hidden=!sh.double
 // Use the same walk as Next and swipes, keeping the stored geometry order intact.
 const tabs=sh.double?[...new Set(shelfPath(sh).map(id=>z.get(id).face))]:[]
 selector.innerHTML=tabs.map(f=>btn('editpart:'+f.parts[f.reverse?f.parts.length-1:0].id,f.name,null,f===face?'chosen':'','aria-pressed="'+(f===face)+'"')).join('')
 const strip=$('.sectionStrip')
 const lengths=sectionWidths(face)
 const scale=44/Math.min(...lengths)
 // WebKit can omit the flex bases from max-content. Include both 1px borders.
 strip.style.width=Math.ceil(scale+2)+'px'
 strip.innerHTML=n===1?'<span class="chosen">1</span>':ordered.map((p,i)=>btn('editpart:'+p.id,String(i+1),null,p===part?'chosen':'',
  'aria-pressed="'+(p===part)+'" style="flex:'+lengths[i]+' 0 '+lengths[i]*scale+'px"')).join('')
 centerSection(strip.parentElement)
 $('#zoneTags').value=part.tags
 $('#zoneAliases').value=part.aliases
 $('[data-act=nextGenre]').textContent=next?'次へ':'終了'
 $('[data-act=nextGenre]').setAttribute('aria-label',next?'次の区画に入力':'入力を終了')
 $('#zoneTags').enterKeyHint=next?'next':'done'
 const count=live(editor.products).filter(p=>places(p).includes(part.id)).length
 $('[data-act=shelfTools] small').textContent=count+'品'
}
function bindEditorPanel(){
 if(!editor.id)return
 setEditorFields()
 // The selection may change while the keyboard hides the strip.
 new ResizeObserver(([entry])=>centerSection(entry.target)).observe($('.stripWindow'))
 bindGrip()
 // Cancel the focus change on mousedown. Canceling pointerdown can suppress WebKit’s click.
 $('.sectionEditor').addEventListener('mousedown',e=>{
  if(e.target.closest('[data-act=nextGenre],[data-act^="editpart:"]')&&document.activeElement?.matches('.editFields input'))e.preventDefault()
 })

 for(const field of [$('#zoneTags'),$('#zoneAliases')]){
  field.oninput=()=>{
   const a=z.get(editor.id)
   if(editor.field!==field){
    rememberShelf(a.s)
    editor.field=field
   }
   a.part[field.name]=field.value
   map.redraw()
  }
  field.onblur=()=>{editor.field=null}
  field.onkeydown=e=>{
   if(e.key!=='Enter'||e.isComposing||e.keyCode===229)return
   e.preventDefault()
   if(field.name==='tags')nextGenre()
   else field.blur()
  }
 }
}
function chooseEdit(id,zoom=map.targetZoom(),keepScroll=false){
 const repeat=id&&editor.id===id
 const panel=$('.sectionEditor')
 if(!repeat){
  map.holdScale()
  editor.field=null;editor.id=id||''
  if(!id||!panel){
   panel?.remove();$('.editHint')?.remove()
   if(!editor.panel)editor.panel=1
   $('.mapPage').insertAdjacentHTML('beforeend',editorPanel())
   bindEditorPanel()
  }else{
   if(!editor.panel)snapPanel(1)
   setEditorFields()
   if(!keepScroll)$('.editFields').scrollTop=0
  }
  map.setPins({browseIds:id?[id]:[]})
 }
 if(id)map.fly(id,repeat?Math.min(16,zoom*1.6):zoom,true)
}
function nextGenre(){
 const next=nextPart()
 if(!next){document.activeElement?.blur();return}
 const typing=document.activeElement?.matches('.editFields input')
 chooseEdit(next,map.targetZoom(),true)
 if(!typing)return
 const field=$('#zoneTags')
 if(document.activeElement!==field&&document.documentElement.classList.contains('keyboard'))field.focus({preventScroll:true})
 if(document.activeElement===field)field.setSelectionRange(0,field.value.length)
}
function applyShelfForm(sh,id,locs){
 const changed=live(editor.products).filter(v=>locs.has(v.id)&&JSON.stringify(locs.get(v.id))!==JSON.stringify(places(v)))
 const original=idIn(editor.shelves,sh.id)
 if(changed.length||JSON.stringify(original)!==JSON.stringify(sh)){
  rememberShelf(original,changed)
  for(const v of changed)Object.assign(v,withPlaces(v,locs.get(v.id)))
  Object.assign(original,sh)
 }
 editor.id=id;editor.field=null
 close();render()
 map.fly(id,map.targetZoom(),false)
}

// Local undo is per action. Applying these edits is one operation in the map editor.
function editShelf(original,initialId){
 const ids=new Set(shelfPath(original))
 const products=live(editor.products).filter(v=>places(v).some(k=>ids.has(k)))
 let sh=clone(original),id=initialId,locs=new Map(products.map(v=>[v.id,places(v)]))
 let tab='size',edge,amount=2,confirming=false,editing,noticeTimer
 const history=[]
 const head=btn('cancelAdjust','キャンセル')+'<h2 id="adjustTitle" tabindex="-1">区画の調整</h2><div>'+square('undoAdjust','元に戻す','Undo2')+'<button type="submit">適用</button></div>'
 modal('区画の調整','',()=>{
  if(confirming)return
  if(inSheet('[name=pick]:checked'))return notify('移動するか、選択を解除してください。',false,true)
  applyShelfForm(sh,id,locs)
 },'#adjustTitle',head)
 const form=sheet.querySelector('form'),body=form.querySelector('.body')
 form.className='adjust'
 form.querySelector('header').className='editorTitle'
 const undo=form.querySelector('[data-act=undoAdjust]')
 const inSheet=sel=>form.querySelector(sel)
 function clearNotice(){
  clearTimeout(noticeTimer)
  inSheet('.adjustMsg')?.remove()
 }
 function notify(text,canUndo=false,warning=false){
  clearNotice()
  const note=document.createElement('div')
  note.className='adjustMsg'+(warning?' notice':'')
  note.innerHTML='<span role="status">'+esc(text)+'</span>'+(canUndo?btn('undoJoin','元に戻す'):'')
  form.append(note)
  noticeTimer=setTimeout(()=>note.remove(),canUndo?5000:3200)
 }
 function record(){
  history.push(clone({sh,id,locs,edge,tab}))
  if(history.length>100)history.shift()
  undo.disabled=false
 }
 function context(){
  const face=sh.faces.find(f=>idIn(f.parts,id)),parts=sectionOrder(face)
  const i=parts.findIndex(p=>p.id===id)
  if((edge!==i&&edge!==i-1)||edge<0||edge>=parts.length-1)edge=Math.min(i,parts.length-2)
  const here=products.filter(v=>locs.get(v.id).includes(id))
  return {face,parts,i,here,pair:sectionPair(face,edge)}
 }
 function selectPart(key){
  if(!shelfPath(sh).includes(key))return
  id=key;edge=undefined;amount=2
  draw()
 }
 function move(rows,from,to){
  for(const v of rows){
   const next=locs.get(v.id).map(k=>k===from?to:k)
   locs.set(v.id,[...new Set(next.filter(Boolean))])
  }
 }
 function partBar(face,parts){
  const widths=sectionWidths(face),scale=54/Math.min(...widths)
  const bar=inSheet('.sectionStrip')
  bar.style.width=Math.ceil(scale+2)+'px'
  bar.innerHTML=parts.map((p,i)=>{
   const count=products.filter(v=>locs.get(v.id).includes(p.id)).length
   const mark=tab==='size'&&i===edge?' activeEdge':''
   return '<button type="button" data-act="part:'+p.id+'" aria-pressed="'+(p.id===id)+'" class="'+(p.id===id?'chosen':'')+mark+
    '" style="flex:'+widths[i]+' 0 '+widths[i]*scale+'px">'+(i+1)+'<small>'+count+'品</small></button>'
  }).join('')
  const win=bar.parentElement
  centerSection(win)
  // Keep the chosen boundary in view even when a wide section fills the strip.
  const mark=bar.querySelector('.activeEdge')
  if(mark){
   const x=mark.offsetLeft+mark.offsetWidth
   const pad=Math.min(46,win.clientWidth/3)
   win.scrollLeft=Math.max(x-win.clientWidth+pad,Math.min(win.scrollLeft,x-pad))
  }
 }
 function divisionControls(face,i){
  const limit=Math.floor(sectionWidths(face)[i]*100+1e-8)
  amount=Math.max(2,Math.min(limit,amount))
  return limit>=2?'<div class="splitLine"><div class="stepper">'+
   square('fewer','分割数を減らす','Minus')+'<input type="number" inputmode="numeric" aria-label="分割数" min="2" max="'+limit+'" value="'+amount+'" name="pieces">'+
   square('more','分割数を増やす','Plus')+'</div>'+btn('divide:'+id,'等分する','Scissors','primary')+'</div>':info('これ以上細かく分割できません。')
 }
 function resizeView(face,parts,i,pair){
  let adjust=''
  if(pair){
   const edges=[i-1,i].filter(k=>k>=0&&k<parts.length-1)
   adjust='<section class="boundary"><div class="adjustLine"><b>境界を移動</b>'+
    (edges.length>1?'<div class="segments">'+edges.map(k=>btn('edge:'+k,(k+1)+' と '+(k+2),null,k===edge?'chosen':'','aria-pressed="'+(k===edge)+'"')).join('')+'</div>':'')+
    '</div><div class="ratios"><span></span><span></span></div><div class="dragBoundary">'+
    square('narrow','前の区画を狭くする','Minus')+
    '<input name="boundary" aria-label="隣り合う2区画の幅の比率" type="range" min="'+pair.min+'" max="'+(1-pair.min)+'" step="any" value="'+pair.ratio+'">'+
    square('widen','前の区画を広くする','Plus')+'</div>'+
    '<div class="adjustLine">'+btn('halves','同じ幅にする',null,'small')+btn('join:'+id,(edge+1)+' と '+(edge+2)+' を統合','Layers','small')+'</div></section>'
  }
  return '<div class="adjustLine"><b>区画 '+(i+1)+' を分割</b><div class="divisionControls">'+divisionControls(face,i)+'</div></div>'+adjust+
   '<details><summary>棚の位置・長さを調整</summary>'+input('横位置','x',sh.x,'type="number" min="-9999" max="9999" step="any" required')+input('縦位置','y',sh.y,'type="number" min="-9999" max="9999" step="any" required')+
   (sh.corners?info('角の棚は接続形状を維持します。'):input('長さ','h',sh.h,'type="number" min="5" max="1500" step="any" required'))+'</details>'
 }
 function productView(parts,i,here){
  const extras=here.filter(v=>locs.get(v.id)[0]!==id)
  const dest=parts[i+1]||parts[i-1]
  const options=dest?parts.map((p,j)=>p.id===id?'':'<option value="'+p.id+'" '+(p===dest?'selected':'')+'>区画 '+(j+1)+'　'+esc(p.tags)+'</option>').join(''):'<option>移動先なし</option>'
  const enabled=here.length&&dest
  const rows=here.map(v=>'<label class="option">'+(dest?'<input type="checkbox" name="pick" value="'+v.id+'">':'')+'<span class="grow">'+esc(v.name)+'</span>'+(locs.get(v.id)[0]===id?'':'<small>サブ</small>')+'</label>').join('')
  return '<div class="moveLine"><label>移動先<select name="destination" '+(enabled?'':'disabled')+'>'+options+'</select></label>'+
   btn('moveItems','移動','ArrowRight','primary','disabled')+'</div>'+
   '<div class="adjustLine pickHeading"><b>区画 '+(i+1)+' の商品</b>'+btn('pickAll','すべて選択',null,'small',enabled?'':'disabled')+'</div>'+
   '<div class="moveRows">'+(!here.length?info('この区画に登録された商品はありません。'):dest?'':info('区画を分割すると、商品を移動できます。'))+rows+
   (extras.length?btn('removeextras:'+id,'この区画のサブを一括解除（'+extras.length+'品）',null,'danger wide'):'')+'</div>'
 }
 function draw(){
  const {face,parts,i,here,pair}=context()
  const scroll=inSheet('.adjustWork')?.scrollTop||0
  clearNotice()
  editing=null;undo.disabled=!history.length
  const tabs=[...new Set(shelfPath(sh).map(key=>sh.faces.find(f=>idIn(f.parts,key))))]
  const title=sh.f+'F　棚'+String(sh.no).padStart(2,'0')+(sh.double?'　'+face.name:'')
  const switcher=sh.double?'<div class="faceSwitch">'+tabs.map(f=>btn('part:'+(f===face?id:sectionOrder(f)[0].id),f.name,null,f===face?'chosen':'','aria-pressed="'+(f===face)+'"')).join('')+'</div>':''
  body.innerHTML='<div class="adjustTop"><div id="diagram">'+diagram(sh,id)+'</div><div><small>'+esc(title)+'</small><h2>区画 '+(i+1)+' / '+parts.length+'</h2><span>'+esc(parts[i].tags||'ジャンル未登録')+'</span></div></div>'+
   switcher+'<div class="stripWindow"><div class="sectionStrip"></div></div>'+
   '<div class="segments adjustTabs">'+btn('sizeMode','分割・幅',null,tab==='size'?'chosen':'','aria-pressed="'+(tab==='size')+'"')+btn('moveMode','商品を移動（'+here.length+'）',null,tab==='move'?'chosen':'','aria-pressed="'+(tab==='move')+'"')+'</div>'+
   (tab==='move'?productView(parts,i,here):'<div class="adjustWork">'+resizeView(face,parts,i,pair)+info('「適用」でマップに戻り、「完了」で保存します。')+'</div>')
  partBar(face,parts)
  if(tab==='size'){
   syncAmount()
   if(pair)syncBoundary(pair)
   inSheet('.adjustWork').scrollTop=scroll
  }
  sheet.scrollTop=0
 }
 function syncAmount(){
  const el=inSheet('[name=pieces]')
  if(!el)return
  const n=el.valueAsNumber
  inSheet('[data-act=fewer]').disabled=n<=2
  inSheet('[data-act=more]').disabled=n>=Number(el.max)
  inSheet('[data-act^="divide:"]').disabled=!el.value||!el.validity.valid
  if(el.value&&el.validity.valid)amount=n
 }
 function syncBoundary(pair){
  const range=inSheet('[name=boundary]'),pct=+(pair.ratio*100).toFixed(1)
  range.value=pair.ratio
  range.disabled=pair.min>=.5-1e-9
  range.setAttribute('aria-valuetext','区画 '+(edge+1)+' が '+pct+'%')
  inSheet('.ratios span').textContent='区画 '+(edge+1)+'　'+pct+'%'
  inSheet('.ratios span:last-child').textContent='区画 '+(edge+2)+'　'+ +(100-pct).toFixed(1)+'%'
  inSheet('[data-act=narrow]').disabled=pair.ratio<=pair.min+1e-8
  inSheet('[data-act=widen]').disabled=pair.ratio>=1-pair.min-1e-8
 }
 function changeWidth(ratio,drag=false){
  clearNotice()
  const {face,parts,i,pair}=context()
  if(!pair||Math.abs(pair.ratio-ratio)<1e-10)return
  if(!drag||editing!=='boundary')record()
  editing=drag?'boundary':null
  resizePair(face,edge,ratio)
  syncBoundary(sectionPair(face,edge))
  inSheet('.divisionControls').innerHTML=divisionControls(face,i)
  syncAmount()
  inSheet('#diagram').innerHTML=diagram(sh,id)
  partBar(face,parts)
 }
 function syncPick(){
  const n=form.querySelectorAll('[name=pick]:checked').length
  clearNotice()
  const move=inSheet('[data-act=moveItems]')
  move.disabled=!n;move.lastChild.textContent=n?n+'品を移動':'移動'
  move.setAttribute('aria-label',move.textContent)
  const toggle=inSheet('[data-act=pickAll]')
  toggle.textContent=n===form.querySelectorAll('[name=pick]').length?'すべて解除':'すべて選択'
  toggle.setAttribute('aria-label',toggle.textContent)
 }
 form.oninput=e=>{
  const el=e.target
  clearNotice()
  if(el.name==='pieces')syncAmount()
  if(el.name==='boundary')changeWidth(el.valueAsNumber,true)
  if(el.name==='pick')syncPick()
  if(['x','y','h'].includes(el.name)&&el.validity.valid){
   if(editing!==el.name)record()
   editing=el.name
   sh[el.name]=el.valueAsNumber
   inSheet('#diagram').innerHTML=diagram(sh,id)
  }
 }
 form.onkeydown=e=>{
  if(e.key==='Enter'&&e.target.name==='pieces'){
   e.preventDefault()
   e.target.blur()
  }
 }
 form.onchange=()=>{editing=null}
 function confirmRemoval(names){
  clearNotice()
  confirming=true
  const box=document.createElement('div')
  box.className='adjustConfirm'
  box.innerHTML='<section role="alertdialog" aria-modal="true" aria-labelledby="removalTitle"><b id="removalTitle">サブの売り場を解除しますか？</b>'+
   info(names.join('、')+' のメインの売り場と商品は残ります。')+
   '<div class="adjustLine">'+btn('backAdjust','キャンセル')+btn('confirmAdjust','解除する',null,'danger')+'</div></section>'
  form.append(box)
  form.querySelector('header').inert=true
  body.inert=true
  inSheet('[data-act=backAdjust]').focus({preventScroll:true})
 }
 function dismiss(){
  inSheet('.adjustConfirm').remove()
  confirming=false
  form.querySelector('header').inert=false
  body.inert=false
  inSheet('[data-act^="removeextras:"]')?.focus({preventScroll:true})
 }
 form.onclick=e=>{
  const button=e.target.closest('[data-act]')
  if(!button)return
  e.stopPropagation()
  const [cmd,key]=button.dataset.act.split(':')
  const {face,parts,i,here,pair}=context()
  if(cmd==='backAdjust'){dismiss();return}
  if(cmd==='confirmAdjust'){
   dismiss()
   record()
   move(here.filter(v=>locs.get(v.id)[0]!==id),id,'')
   draw();notify('この区画のサブ登録を解除しました。');return
  }
  if(confirming)return
  if(cmd==='cancelAdjust'){close();return}
  if(cmd==='undoAdjust'||cmd==='undoJoin'){
   const old=history.pop()
   if(old){
    sh=old.sh;id=old.id;locs=old.locs;edge=old.edge;tab=old.tab
    amount=2;draw();notify('ひとつ前に戻しました。')
   }
   return
  }
  if(cmd==='part'||cmd==='zone'){selectPart(key);return}
  if(cmd==='sizeMode'||cmd==='moveMode'){tab=cmd==='sizeMode'?'size':'move';draw();return}
  if(cmd==='edge'){edge=Number(key);draw();return}
  if(cmd==='narrow'||cmd==='widen'||cmd==='halves'){
   changeWidth(cmd==='halves' ? .5 : pair.ratio+(cmd==='widen' ? .01 : -.01));return
  }
  if(cmd==='more'||cmd==='fewer'){
   clearNotice()
   const el=inSheet('[name=pieces]')
   el.value=Math.max(2,Math.min(Number(el.max),amount+(cmd==='more'?1:-1)))
   syncAmount();return
  }
  if(cmd==='divide'){
   record()
   if(!splitSection(face,id,amount)){history.pop();return notify('分割数を確認してください',false,true)}
   edge=i
   const message=amount+'等分しました。'+(here.length?'元の'+here.length+'品は区画 '+(i+1)+' にあります。':'')
   amount=2;draw();notify(message);return
  }
  if(cmd==='join'&&pair){
   const message='区画 '+(edge+1)+' と '+(edge+2)+' を統合しました'
   record()
   const old=joinSections(face,edge,id)
   if(!old){history.pop();undo.disabled=!history.length;return notify('ジャンルと別名の長さを確認してください',false,true)}
   move(products,old,id)
   edge=undefined;amount=2
   draw();notify(message,true);return
  }
  if(cmd==='pickAll'){
   const all=form.querySelectorAll('[name=pick]'),on=Array.from(all).some(el=>!el.checked)
   for(const el of all)el.checked=on
   syncPick();return
  }
  if(cmd==='moveItems'){
   const picked=new Set(new FormData(form).getAll('pick')),to=inSheet('[name=destination]').value
   if(!picked.size||!idIn(parts,to)||id===to)return
   record()
   move(here.filter(v=>picked.has(v.id)),id,to)
   draw();notify(picked.size+'品を区画 '+(parts.findIndex(p=>p.id===to)+1)+' に移動しました。');return
  }
  if(cmd==='removeextras'){
   const names=here.filter(v=>locs.get(v.id)[0]!==id).map(v=>v.name)
   confirmRemoval(names)
  }
 }
 draw()
}
// WebKit can show a keyboard focus ring on the settings row after a sheet closes by touch.
document.addEventListener('pointerdown',e=>root.classList.toggle('touchPrefs',e.pointerType==='touch'&&tab==='settings'),true)
document.addEventListener('keydown',()=>root.classList.remove('touchPrefs'),true)
function settings(){
 const setting=(name,body,note='')=>'<section class="prefGroup"><h3>'+esc(name)+'</h3><div class="prefRows">'+body+'</div>'+note+'</section>'
 const toggle=(action,label,ic,on)=>'<button type="button" role="switch" aria-checked="'+on+'" class="menu prefSwitch" data-act="'+action+'">'+icon(ic)+'<span>'+esc(label)+'</span><i aria-hidden="true"></i></button>'
 const tagged=[...z.values()].filter(a=>a.part.tags.trim()).length
 const store=s.shop?'<div class="storeHeading">'+icon('Store',25)+details(s.shop.name,s.shop.floors.length+'フロア　商品 '+live(s.products).length+'品')+'</div>':''
 const mapSettings=s.shop?
  row('compass','マップの向き','Compass',({fixed:'固定',step:'90度単位',smooth:'連続'})[s.prefs.rotation])+
  toggle('toggleedit','編集ボタンを表示','Pencil',s.prefs.edit)+
  row('genres','ジャンル管理','Tags',tagged+' / '+z.size+' 区画')+
  row('storeMenu','店舗データ','Layers'):
  row('import:store','店舗データを読み込む','FileUp')
 return '<div class="page settings">'+tabTitle('設定')+'<div class="scroll" id="mainScroll">'+store+
  setting('マップ',mapSettings,s.shop?'':info('店舗ファイルを読み込むと、棚の位置やジャンルを確認できます。'))+
  setting('家族との共有',row('device','この端末の名前','Smartphone',device())+
   row('familyout','家族データを書き出す','Share')+row('import:family','家族データを統合','FolderSync'),
   info('店舗マップ・商品・セットを共有します。')+info('前回の統合　'+date(s.merged)))+
  setting('バックアップ',backupSummary()+
   row('export:backup','全体を書き出す','Download')+row('import:backup','バックアップから復元','RefreshCw')+
   row('points','復元ポイント','History',points.length+'件')+toggle('notify','バックアップのお知らせ','Clock3',s.prefs.notify),
   info('機種変更に備えて、履歴と設定を含む全体を「ファイル」に保存できます。'))+
  setting('データ管理',row('dataInfo','登録データの詳細','Database')+row('erasehistory','購入履歴を削除','Trash2'))+
  setting('MyMarket　'+VERSION,row('help','使い方','BookOpen')+row('checkupdate','更新を確認','RefreshCw'),
   '<p class="hint localStatus">'+icon('Smartphone',16)+'端末内に保存<span id="offlineState"></span></p>')+
  '</div></div>'
}
function backupSummary(){
 // dirty counts changes for reminders, not every keystroke or preference.
 const changes=s.exported?'書き出し後の変更（目安）':'変更の目安'
 return '<div class="backupSummary"><div>最終書き出し<span>'+date(s.exported)+'</span></div>'+
  '<div>'+changes+'<span>'+s.dirty+'件</span></div></div>'
}
function switchSetting(key,action){
 s.prefs[key]=!s.prefs[key]
 $('[data-act="'+action+'"]').setAttribute('aria-checked',String(s.prefs[key]))
 persist()
}
function showOfflineState(){
 const label=$('#offlineState')
 if(!label)return
 label.textContent=navigator.serviceWorker?.controller?'オフライン対応中':
  'serviceWorker' in navigator?'オフライン準備中':'オフライン未対応'
}
function storeMenu(){
 modal('店舗データ',info('フロアマップ・棚の区切り・ジャンル・大分類を扱います。商品や買い物リストは含みません。')+
  row('import:store','店舗データを読み込む','FileUp')+row('export:store','店舗データを書き出す','Download')+
  info('大分類だけのファイルもここから読み込めます。変更内容は取り込み前に確認できます。'))
}
function dataInfo(){
 const products=live(s.products)
 const total=(title,value)=>'<div><dt>'+esc(title)+'</dt><dd>'+esc(value)+'</dd></div>'
 modal('登録データの詳細','<dl class="dataTotals">'+total('登録商品',products.length+'品')+
  total('うち場所未登録',products.filter(p=>!p.loc).length+'品')+
  total('セット',live(s.sets).length+'件')+total('買い物リスト',s.list.length+'品')+
  total('購入履歴',s.history.length+'回')+total('棚と区画',s.shelves.length+'棚　'+z.size+'区画')+
  total('ジャンル',genreIndex(s.shelves).length+'種類')+
  total('データ容量の目安',Math.ceil(new Blob([JSON.stringify(s)]).size/1024)+' KB')+'</dl>'+
  info('容量は現在のデータをJSONにした場合の目安です。復元ポイントとアプリ本体は含みません。'))
}
function genreList(){
 const editable=s.prefs.edit
 const filters='<div class="zoneFilters"><label>フロア<select id="genreFloor"><option value="">すべて</option>'+
  sections().reverse().map(f=>'<option value="'+f.n+'">'+f.n+'F</option>').join('')+'</select></label>'+
  '<label><input id="missingGenre" type="checkbox">未設定のみ</label></div>'
 modal('ジャンル管理','<div class="zoneSearch">'+qbox('','ジャンル名・別名・棚番号')+filters+
  '<small id="zoneTally" role="status"></small></div>'+
  (editable?'':info('閲覧のみです。編集するには設定の「編集ボタンを表示」をオンにしてください。'))+
  '<div id="genresList"></div>')
 const query=$('#query'),floor=$('#genreFloor'),missing=$('#missingGenre')
 const all=[...z.values()].sort((a,b)=>a.s.f-b.s.f||a.s.no-b.s.no)
 function show(){
  const term=norm(query.value)
  const areas=all.filter(a=>!floor.value||a.s.f===+floor.value)
  const shown=areas.filter(a=>(!missing.checked||!a.part.tags.trim())&&
   [a.where,a.part.tags,a.part.aliases,'棚'+a.s.no].some(v=>norm(v).includes(term)))
  $('#zoneTally').textContent=shown.length+' / '+areas.length+' 区画'
  $('#genresList').innerHTML=shown.map(a=>editable?row('editshelf:'+a.part.id,a.where,'Pencil',a.part.tags||'未設定'):
   '<div class="menu">'+icon('MapPin',18)+'<span>'+esc(a.where)+'</span><small>'+esc(a.part.tags||'未設定')+'</small></div>').join('')||empty('該当する区画がありません')
  sheet.scrollTop=0
 }
 query.oninput=floor.onchange=missing.onchange=show
 show()
}
function help(){
 const topic=(title,...lines)=>'<details><summary>'+esc(title)+icon('ChevronDown',18)+'</summary>'+lines.map(info).join('')+'</details>'
 modal('MyMarket の使い方','<div class="helpTopics">'+
  topic('買い物リストを作る','商品名を入力して候補をタップします。改行で候補が1件ならその商品を、上矢印で入力した名前をそのまま追加します。同じ読みの候補が複数あるときは商品を選んでください。','行をタップすると数量・単位・メモと陳列場所を確認できます。左にスワイプすると削除できます。')+
  topic('マップで売り場を探す','「ジャンル」で全体を見ると、設定済みの階には大分類が表示されます。拡大すると区画ごとの名前が増えます。名前が見えない区画もタップで確認できます。同じ区画を再度タップすると拡大し、余白で選択を解除します。','一覧から選ぶとそのジャンルに絞って表示します。「次へ」で別の売り場に移動できます。地図から選ぶと周囲の名前も残ります。','「商品を見る」で区画の商品を開きます。別の棚をタップするか、見出しを左右になぞって区画を移動できます。「一覧へ」で最後に選んだ区画に戻ります。')+
  topic('買い物中の操作','商品名で場所を表示し、同じ商品をタップすると拡大します。二重丸がメインの売り場です。「ほか○か所」でほかの場所も確認できます。地図の数字でリストを絞り込み、「全件表示」で解除します。','チェックで取得済みにし、… から見送りや数量変更ができます。上下矢印で取得済みと見送りを下へ移動できます。パネルの見出しを上下にドラッグして高さを変えられます。','買い物を終了すると取得済みの商品が履歴に残り、見送りと未取得の商品は次回のリストに残ります。')+
  topic('場所未登録の商品を探す','買い物中に場所未登録の商品を選び、地図の区画をタップするか「ジャンル一覧」から探します。探している商品名の横にある「ここに登録」で、選択中の区画を覚えます。下のパネルを最小化しても登録できます。','登録は任意です。場所を覚えずにチェックすることもできます。')+
  topic('商品・棚・ジャンルを編集する','商品の詳細から「商品情報を変更」を開くと、名前やよみ、別名、陳列場所を変更できます。','マップの「編集」で区画を選び、ジャンルを入力します。「次へ」で続けて登録できます。「区画・商品の調整」で分割や幅の変更、商品の移動ができます。最後に「完了」で保存します。','編集画面の「ジャンル」で拡大時の名前の表示を切り替えられます。設定の「ジャンル管理」では階ごとに未設定の区画を探せます。')+
  topic('家族と共有する','リストだけを送るときは「リスト」右上の共有ボタンから商品を選びます。受け取ったファイルは同じメニューの「リストを受信」で読み込み、追加か置換を選びます。','商品や棚の変更は設定の「家族データを書き出す」で共有し、受け取る側で「家族データを統合」を選びます。自動同期は行いません。')+
  topic('バックアップと復元','端末を替えたりアプリを削除したりする前に「全体を書き出す」を選び、iPhoneの「ファイル」で保存を確認してください。最終書き出しは操作日時です。変更件数は商品や棚の編集などを数えた目安です。','「バックアップから復元」は現在のデータを置き換えます。「復元ポイント」からはデータを取り込む前の状態に戻せます。端末内に最新3件まで保持します。')+
  topic('オフライン利用と更新','データはこの端末に保存されます。初回の読み込みはオンラインで行ってください。更新通知が表示されたら、入力や買い物を終えてから「最新版に更新」を押してください。')+
  '</div>'+info('この端末のデータを読み込み済みです。')+btn('reload','再読み込み','RefreshCw','wide'))
}
const kinds={family:'家族データ',store:'店舗データ',backup:'全体バックアップ',list:'買い物リスト'}
const supportsTextFile=type=>type==='family'||type==='list'
function fileOptions(alternate,type){
 if(!alternate)return ''
 const receive=type==='list'?'リストを受信':'家族データを統合'
 return '<details class="shareHelp"><summary>LINEが共有先に出ないとき</summary>'+
 info('「ファイルに保存」後、LINEのトークで「＋」→「ファイル」から選べます。選べない場合は、同じ内容のテキストファイル（.txt）も試せます。')+
 (navigator.canShare?.({files:[alternate]})?row('sharetxt','取り込み用の .txt を共有','Share'):'')+
 row('downloadtxt','取り込み用の .txt を保存','Download')+
 info('受け取った人はファイルを保存して、MyMarketの「'+receive+'」で選んでください。'+(type==='list'?'トークに貼り付けた文章は取り込めません。':'店舗図と商品を含むため、送信先を確認してください。'))+'</details>'
}
function listMenu(){
 modal('買い物リストの共有',(s.list.length?row('sendlist','送る商品を選ぶ','Share'):info('送信する品目を追加してください。'))+row('import:list','リストを受信','FileUp'))
}
function chooseList(){
 modal('送る商品を選択',checkRows(s.list,true)+submit('共有方法を選ぶ'),f=>{
 const chosen=s.list.filter(i=>f[i.id]);if(!chosen.length)return toast('品目を選択してください')
 exportFile('list',{list:chosen})
 })
}
function exportFile(type,data){
 const {shop,shelves,sets,products}=s
 const obj=pack(type,clone(data||(type==='store'?{shop,shelves}:type==='family'?{shop,shelves,products,sets}:s)),device())
 if(type==='family'||type==='list')obj.senderID=deviceID
 const filename='MyMarket-'+type+'-'+new Date().toISOString().slice(0,10)+'.json'
 const file=new File([JSON.stringify(obj)],filename,{type:'application/json'})
 const alternate=supportsTextFile(type)?new File([file],filename.replace(/\.json$/,'.txt'),{type:'text/plain'}):null
 const text=type==='list'?'【買い物リスト】'+data.list.length+'品\n'+data.list.map(i=>'・'+i.name+(amount(i)?' '+amount(i):'')+(i.memo?'（'+i.memo+'）':'')).join('\n'):''
 exportRequest={file,alternate,text,type}
 modal(kinds[type]+'を書き出す',
 (type==='backup'?info('店舗・商品・セット・リスト・履歴・設定をまとめて書き出します。保存後は「ファイル」で確認してください。'):'')+info(device()+'　'+Math.ceil(file.size/1024)+' KB')+
 (type!=='list'?info('店舗や個人の情報を含みます。共有先と保存先を確認してください。'):'')+
 btn('download','ファイルに保存','Download','wide primary')+
 (navigator.canShare?.({files:[file]})?row('sharefile','JSONファイルを共有','Share'):info('JSONを保存してから共有してください。'))+
 (text?(navigator.share?row('sharetext','テキストを共有','Share'):'')+row('copy','テキストをコピー','Copy'):'')+
 fileOptions(alternate,type)+(text?'<pre>'+esc(text)+'</pre>':''))
}
async function send(kind){
 const {text,type}=exportRequest
 const file=kind.endsWith('txt')?exportRequest.alternate:exportRequest.file
 const download=kind==='download'||kind==='downloadtxt'
 try{
 if(download){
  const a=document.createElement('a');const url=URL.createObjectURL(file)
  a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
 }else if(kind==='copy')await navigator.clipboard.writeText(text)
 else await navigator.share(kind==='sharetext'?{text}:{files:[file]})
 if(type==='backup'){s.dirty=0;s.exported=Date.now();refresh()}else close()
 toast(kind==='copy'?'コピーしました':download?'書き出しました。保存先をご確認ください':'共有メニューに渡しました')
 }catch(e){if(e.name!=='AbortError')toast('共有できませんでした。ファイル保存をお試しください')}
}
function requestFile(type){
 file.accept=supportsTextFile(type)?'.json,application/json,.txt,text/plain':'.json,application/json'
 importType=type;file.value='';file.click()
}
file.onchange=async()=>{
 const selected=file.files[0];if(!selected)return
 try{
 if(selected.size>32*1024*1024)throw Error('32 MB以内のファイルを選んでください')
 reviewFile(validate(JSON.parse(await selected.text()),importType))
 }catch(e){modal('読み込めませんでした',info('現在のデータは変更していません。')+info(e instanceof SyntaxError||e instanceof TypeError?'形式を確認してください。':e.message))}
}
function describe(r,index){
 if(!r)return 'なし'
 if(r.deleted)return '削除'
 if(r.faces){
  const faces=r.faces.map(f=>f.name+' '+f.parts.map(p=>
   (p.tags||'未設定')+(p.aliases?'（'+p.aliases+'）':'')+(p.end<1?' '+Number((p.end*100).toFixed(2))+'%まで':'')
  ).join(' / ')).join('　')
  return r.f+'F 棚'+r.no+'　'+faces+'　位置（'+r.x+', '+r.y+'） 幅'+r.w+' 長さ'+r.h+' 角度'+r.angle+'°'
 }
 if(r.items)return r.name+'　'+r.items.map(i=>i.name+amount(i)+(i.memo?'（'+i.memo+'）':'')).join('・')
 return [r.name,r.ruby,r.aka,r.unit,places(r).map(k=>index.get(k)?.where).join(' ／ ')||'場所未登録'].filter(Boolean).join('　')
}
const importTypes={shelves:'棚',products:'商品',sets:'セット'}
function familySummary(d,review,t){
 const areas=(review.areaUpdates||[]).map(({n,labels,replace})=>group(n+'F　大分類を'+(replace?'置換':'追加')+'（'+labels.length+'件）',
  info(labels.map(a=>a[2]).join('、')))).join('')
 if(t==='store'&&!d.shelves.length)return areas?areas+info('大分類だけを反映します。棚の区切り、ジャンル、商品はそのままです。'):info('大分類に変更はありません。')
 const totals=Object.keys(importTypes).filter(key=>key in d).map(key=>{
  const rows=review.changes.filter(e=>e.key===key)
  const added=rows.filter(e=>!e.src&&!e.remote.deleted).length
  return '<tr><th scope="row">'+importTypes[key]+'</th><td>'+added+'</td><td>'+(rows.length-added)+'</td><td>'+review.decisions.filter(e=>e.key===key).length+'</td></tr>'
 }).join('')
 const details=review.changes.map(({key,src,remote:r})=>{
  const title=key==='shelves'?r.f+'F 棚'+r.no:r.name+(others(r)?'（'+places(r).length+'か所）':'')
  const change=r.deleted?'削除記録':src?'更新':'追加'
  return '<li>'+change+'　'+esc(title)+'</li>'
 }).join('')
 return areas+'<table class="receipt"><thead><tr><th>内容</th><th>追加</th><th>更新</th><th>要確認</th></tr></thead><tbody>'+totals+'</tbody></table>'+
 (details?'<details><summary>反映する内容を見る（'+review.changes.length+'件）</summary><ul>'+details+'</ul></details>':'')+
 (!areas&&!details&&!review.decisions.length?info('登録データに変更はありません。'):'')+
 (t==='family'&&d.products.some(p=>others(p))?info('ファイル内の売り場は延べ'+live(d.products).flatMap(places).length+'か所。複数の売り場にある商品は'+live(d.products).filter(p=>others(p)).length+'品です。'):'')+
 (t==='family'?info('購入履歴と個人設定はこの端末のものを維持します。'):'')+
 (s.shop&&d.shop&&review.changes.concat(review.decisions).some(e=>e.key==='shelves')?info('区画がなくなると、旧位置を記録し、残る売り場を優先します。分割した棚では商品の位置を確認してください。'):'')
}
function listDescription(i){
 return [amount(i)||i.unit,i.memo,({done:'取得済み',skip:'見送り',todo:'未取得'})[i.status]].filter(Boolean).join('　')
}
function listComparison(next,items,mode){
 if(mode==='none')return info('受信リストを追加・置換しません。')
 const rows=inspectList(next,items)
 const added=rows.filter(e=>e.kind==='add').length
 const choices=rows.filter(e=>e.kind==='choose')
 if(mode==='replace'){
  return '<p class="notice">現在のリスト '+next.list.length+'品と買い物の進捗・入力中の文字を消し、受信した'+items.length+'品を未取得で登録します。</p>'+
   info('置換される品目　'+(next.list.map(i=>i.name+' '+amount(i)).join('、')||'なし'))
 }
 return info('追加 '+added+'品　同じ内容 '+(rows.length-added-choices.length)+'品　要確認 '+choices.length+'品')+
 (choices.length?info('残す内容を品目ごとに選んでください。数量は合計しません。'):'')+
 choices.map(({row,own})=>'<fieldset><legend>'+esc(row.name)+'</legend>'+
 [own,row].map((r,j)=>'<label><input type="radio" required name="l'+row.id+'" value="'+(j?'remote':'local')+'">'+(j?'受信　':'自分　')+esc(listDescription(r))+'</label>').join('')+'</fieldset>').join('')
}
function reviewFile(doc){
 const d=doc.data,t=doc.type,review=plan(s,doc),remoteZ=d.shelves?zones(d):new Map()
 let html=info([doc.device,doc.date?date(doc.date):'',d.shop?.name].filter(Boolean).join('　'))
 if(doc.senderID&&doc.senderID===deviceID)html+=info('この端末から書き出したファイルです。')
 if(t==='backup')html+=info('現在の店舗・商品・リスト・履歴・設定をすべて置き換えます。復元ポイントはこの端末のものを保持します。')+info('商品 '+live(d.products).length+'品　リスト '+d.list.length+'品　履歴 '+d.history.length+'回')
 if(t==='store'||t==='family'){
  html+=familySummary(d,review,t)
  html+=review.decisions.map(({key,remote,src,collision},k)=>'<fieldset class="recordChoice"><legend>'+importTypes[key]+'　'+esc(remote.name||remote.f+'F 棚'+remote.no)+'</legend>'+
   info(collision?'名前や別名が一致します。同じ項目なら残す方を選んでください。':remote.deleted?'相手の端末で削除されています。':'内容が異なります。残す方を選んでください。')+
   '<label><input type="radio" name="r'+k+'" required value="local">自分　'+esc(describe(src||collision,z))+'</label><label><input type="radio" name="r'+k+'" value="remote">受信　'+esc(describe(remote,remoteZ))+'</label>'+
   (key==='products'&&!remote.deleted&&!(src||collision).deleted&&norm((src||collision).name)===norm(remote.name)&&
    places(remote).some(k=>!places(src||collision).includes(k))?
    '<label><input type="radio" name="r'+k+'" value="combine">売り場をまとめる（自分の登録を優先）</label>':'')+
   (collision&&norm(collision.name)!==norm(remote.name)?'<label><input type="radio" name="r'+k+'" value="both">別々に保持</label>':'')+'</fieldset>').join('')
 }
 if(review.list){
  html+=group('受信リスト '+d.list.length+'品',info(d.list.map(i=>i.name+' '+amount(i)+(i.memo?'（'+i.memo+'）':'')).join('、'))+
   '<label class="field">現在のリスト '+s.list.length+'品への反映<select name="mode">'+(t==='family'?'<option value="none">リストは変更しない</option>':'')+'<option value="add">自分のリストと統合</option><option value="replace">現在のリストをすべて置換</option></select></label>'+
   '<div id="difference" aria-live="polite"></div>')
 }
 const baseLabel=t==='backup'?'全体を復元する':'確認して取り込む'
 const decisions=f=>review.decisions.map((_,i)=>f['r'+i])
 modal(kinds[t]+'の確認',html+submit(baseLabel)+btn('close','キャンセル',null,'wide'),async f=>{
  if(importing)return
  try{
   const next=apply(s,doc,review,decisions(f),f.mode||'none',Object.fromEntries((review.list||[]).map(i=>[i.id,f['l'+i.id]])))
   if(t!=='backup'&&JSON.stringify(next)===JSON.stringify(s)){
    close();toast('変更はありません。現在の内容を維持しました');return
   }
   if(t==='family')next.merged=Date.now()
   next.dirty++
   if(t==='backup')next.prefs.rotation='fixed'
   sheet.querySelector('button[type=submit]').disabled=true
   clearTimeout(later);importing=true
   try{await save(next,s,kinds[t]+'の読込前')}finally{importing=false}
   if(t==='backup')stopRotation()
   s=next;tab=session().active?'shopping':t==='store'?'map':t==='list'?'list':'settings';editor=false;picker=null;close();render();toast('取り込みました')
  }catch(e){if(sheet.open)toast(e.message||'取り込めませんでした。内容を確認してください')}
 })
 if(review.list){
  const form=sheet.querySelector('form'),sel=form.elements.namedItem('mode'),button=form.querySelector('[type=submit]')
  const preview=()=>{
   const answers=decisions(Object.fromEntries(new FormData(form)))
   button.textContent=sel.value==='replace'?'確認してリストを置換':baseLabel
   button.disabled=false
   try{
    if(answers.some(x=>!x)){
     $('#difference').innerHTML=info('上の要確認項目を選ぶと、リストの比較が表示されます。')
     return
    }
    // Compare against the selected catalog, even when a family file includes a list.
    const next=t==='family'?apply(s,doc,review,answers):s
    $('#difference').innerHTML=listComparison(next,review.list,sel.value)
   }catch(e){button.disabled=true;$('#difference').innerHTML=info(e.message)}
  }
  sel.onchange=preview
  form.querySelectorAll('.recordChoice input').forEach(el=>el.onchange=preview)
  preview()
 }
}

let catalogMap
function render(){
 root.disposeGuide?.();root.disposeGuide=null
 root.disposeMap?.()
 root.classList.remove('entering')
 const scroll=$('#mainScroll')?.scrollTop||0
 z=zones(editor||s)
 if(browsing()){
  browse??=newBrowse()
  // The first store can be imported from an already open map tab.
  browse.floor??=currentFloor()?.n
 }
 else if(!picker&&!editor)browse=null
 map?.destroy();map=null
 const page=tab==='locations'?'<div class="page viewLocations">'+backTitle(catalogMap.p.name,'returncatalog')+locationFields(catalogMap.p)+'</div>':
 tab==='list'?listPage():tab==='settings'?settings():tab==='products'?catalog():
 tab==='history'?'<div class="page">'+backTitle('購入履歴')+qbox(historyQuery,'商品名・日付で検索')+'<div class="scroll" id="results">'+historyResults()+'</div></div>':mapPage()
 root.innerHTML=page+(active()||picker||editor?'':'<nav>'+tabs.map(([k,t,ic])=>btn('tab:'+k,t,ic,'navbtn '+(tab===k||tab==='history'&&k==='list'?'on':''))).join('')+'</nav>')
 if(tab==='locations')mountLocations(catalogMap.p,root,catalogMap.start)
 if(tab==='settings')showOfflineState()
 if(tab==='list')bindList()
 if(tab==='products')bindCatalog()
 if(tab==='history')$('#query').oninput=e=>{historyQuery=e.target.value;$('#results').innerHTML=historyResults()}
 if(tab==='map'||active())bindMap()
 if($('#mainScroll'))$('#mainScroll').scrollTop=scroll
 showUpdate()
}
function act(action){
 const [k,id,j]=action.split(':')
 if(picker)return pickerAction(k,id)
 if(tab==='products')catalogScroll=$('#results').scrollTop
 if(editor?.saving)return
 const i=getItem(id),p=product(id),a=z.get(id),b=session()
 switch(k){
 case 'tab':tab=id;editor=false;picker=null;productQuery='';catalogScroll=0;productFilter='all';historyQuery='';refresh();if($('#mainScroll'))$('#mainScroll').scrollTop=0;break
 case 'close':if(detailReturn&&!picker)resumeDetail();else close();break
 case 'history':history();break
 case 'start':start();break
 case 'quick':quick(id);break
 case 'quickadd':modal('商品を追加',pills()+input('商品名','name','','required')+'<div id="quickresults"></div>'+submit('追加'),f=>{
  const {ambiguous,hit}=matchesInput(f.name)
  if(ambiguous)return toast(chooseName)
  addName(f.name,hit?.id)
 },'input')
 sheet.querySelector('input').oninput=e=>$('#quickresults').innerHTML=resultRows(search(e.target.value).slice(0,Math.max(6,exactMatches(s.products,e.target.value).length)),'quick');break
 case 'freq':addName(sheet.freq[id].name,sheet.freq[id].pid);break
 case 'put':addName(p.name,p.id);break
 case 'check':toggle(i);break
 case 'locate':locate(i);break
 case 'edit':
 case 'detail':itemDetail(i);break
 case 'skip':toggle(i,i.status==='skip'?'todo':'skip');break
 case 'remove':
 lastRemoved={i,index:s.list.indexOf(i)};s.list=s.list.filter(x=>x!==i);refresh(1)
 toast('リストから削除しました');$('#toast').insertAdjacentHTML('beforeend',btn('undo','元に戻す'));break
 case 'undo':if(lastRemoved&&!s.list.some(x=>same(x,lastRemoved.i))){s.list.splice(lastRemoved.index,0,lastRemoved.i);lastRemoved=null;refresh(1);toast('元に戻しました')}break
 case 'register':register(i);break
 case 'fromhistory':register(idIn(idIn(s.history,id).items,j));break
 case 'sort':
  b.sortedDone=s.list.filter(i=>i.status==='done').map(i=>i.id)
  b.sortedSkip=s.list.filter(i=>i.status==='skip').map(i=>i.id)
  b.scroll=0;refresh();toast('取得済みと見送りを下に移動しました');break
 case 'saveHere':saveHere();break
 case 'linkHere':if(p&&sheet.open)assignHere(lookingFor(),destination(),p);break
 case 'newHere':if(sheet.open)assignHere(lookingFor(),destination());break
 case 'genrePanel':switchGuide(true);break
 case 'listPanel':switchGuide(false);break
 case 'findGenre':case 'nextSpot':findGenre(+id,k==='nextSpot');break
 case 'unfilter':showAllRows();refresh();break
 case 'finish':complete();break
 case 'expand':if(active()&&Number(id)&&Number(id)!==b.floor){if(expanded.has(+id))expanded.delete(+id);else expanded.add(+id);render()}break
 case 'panel':map.holdScale();snapPanel((panelState().panel+1)%3);break
 case 'display':switchDisplay(id);break
 case 'guideHeight':map.holdScale();snapPanel(browse.panel?0:1);break
 case 'guideProducts':if(mapGuide()&&browse.guide.zone)inspectZone([browse.guide.zone]);break
 case 'clearzone':inspectZone([]);break
 case 'neighbour':stepZone(id);break
 case 'onezone':inspectZone([id]);break
 case 'filters':showFilters();break
 case 'filter':productFilter=id;catalogScroll=0;close();render();break
 case 'saveReading':
 case 'nextReading':{
  const form=sheet.querySelector('form')
  if(form.reportValidity()){advanceReading=k==='nextReading';form.requestSubmit()}
  break
 }
 case 'newproduct':editProduct({name:productQuery.trim()});break
 case 'product':{
  const queue=tab==='products'&&productFilter==='reading'?
   catalogEntries(s.products,productQuery,productFilter).map(r=>r.p.id):[]
  // Start at the selected row, then wrap once so no unread entry is skipped.
  const n=queue.indexOf(p.id)
  editProduct(p,null,false,n<0?[]:queue.slice(n).concat(queue.slice(0,n)))
  break
 }
 case 'show':if(p.loc){
  catalogMap={p,start:p.loc}
  tab='locations';render()
 }else{
  editProduct(p)
  if(s.shop)beginPicker()
 }break
 case 'returncatalog':tab='products';render();catalogMap=null;break
 case 'places':cyclePlaces(i);break
 case 'pick':beginPicker();break
 case 'resume':advanceReading=false;productForm();break
 case 'attach':productDraft=withPlaces(p,[...places(p),productDraft.loc]);commitProduct();break
 case 'reuse':{
  const k=productDraft.loc
  productDraft=!k||places(p).includes(k)?clone(p):withPlaces(p,[k,...places(p).slice(1)])
  productForm();break
 }
 case 'forceproduct':commitProduct();break
 case 'ime':sheet.querySelector('[name=ruby]').value=ime;$('#ime').innerHTML='';break
 case 'delproduct':confirmAction('商品を削除しますか？',p.name+'の登録情報を削除します。リストと履歴の品名は残ります。','削除',()=>{
 update(s.products,{...p,deleted:true});for(const r of s.list)if(r.pid===id)r.pid='';refresh(1)
 });break
 case 'sets':setList();break
 case 'newset':setDraft={id:uid(),name:'',items:[]};setForm();break
 case 'editset':setDraft=clone(idIn(s.sets,id));setForm();break
 case 'setmore':moreMaterial();break
 case 'setadd':material(item(p.name,p));break
 case 'setitem':material(idIn(setDraft.items,id));break
 case 'setback':setForm();break
 case 'setremove':setDraft.items=setDraft.items.filter(t=>t.id!==id);setForm();break
 case 'useset':useSet(idIn(s.sets,id));break
 case 'delset':confirmAction('セットの削除',setDraft.name+'を削除しますか？','削除',()=>{update(s.sets,{...setDraft,deleted:true});refresh(1)});break
 case 'all':case 'none':sheet.querySelectorAll('input[type=checkbox]:not(:disabled)').forEach(x=>x.checked=k==='all');break
 case 'floor':
  if(editor){editor.floor=+id;editor.id='';editor.field=null;render();break}
  if(browsing()){browseFloor(+id);break}
  if(active())showAllRows()
  if(active()&&b.genre&&b.floor===+id)break
  if(active()&&b.genre&&b.guide)moveGuideFloor(b,+id)
  b.floor=+id;b.scroll=0
  if(!active()||!b.genre)b.selected=''
  expanded.clear();refresh();break
 case 'in':map.adjust(1.6);break
 case 'out':map.adjust(.625);break
 case 'full':map.adjust(0);break
 case 'compass':compass();break
 case 'togglelabels':
  if(editor){editor.tags=!editor.tags;map.setPins({tags:editor.tags});$('[data-act=togglelabels]').setAttribute('aria-pressed',editor.tags)}
  else if(active())shopMode(!b.genre)
  break
 case 'editmap':startEditor();break
 case 'endedit':finishEditor(true);break
 case 'cancelEdit':finishEditor(false);break
 case 'discardEdit':exitEditor();break
 case 'undoShelf':undoShelf();break
 case 'unselectShelf':chooseEdit('');break
 case 'editpart':if(id&&editor.id!==id)chooseEdit(id);break
 case 'nextGenre':nextGenre();break
 case 'shelfTools':editShelf(z.get(editor.id).s,editor.id);break
 case 'continuous':editProduct({loc:id},null,true);break
 case 'editshelf':if(s.prefs.edit)startEditor(id);break
 case 'toggleedit':switchSetting('edit',k);break
 case 'genres':genreList();break
 case 'notify':switchSetting('notify',k);break
 case 'device':modal('この端末の名前',input('共有時に表示する名前','device',s.prefs.device)+submit('保存'),f=>{s.prefs.device=f.device.trim();refresh()});break
 case 'import':if(sheet.open)close();requestFile(id);break
 case 'listmenu':listMenu();break
 case 'sendlist':chooseList();break
 case 'export':exportFile(id);break
 case 'familyout':modal('家族データの共有',info('店舗マップ・商品・セットを共有します。購入履歴や個人設定は含みません。')+'<label class="option"><input type="checkbox" name="list">買い物リストも含める</label>'+submit('共有方法を選ぶ'),f=>{
 const {shop,shelves,products,sets,list}=s
 exportFile('family',{shop,shelves,products,sets,...(f.list?{list}:{})})
 });break
 case 'copy':case 'download':case 'sharefile':case 'sharetext':case 'sharetxt':case 'downloadtxt':send(k);break
 case 'points':modal('復元ポイント',info('データを取り込む直前の状態を、この端末に最大3件まで保存します。')+(points.length?points.map((pt,l)=>row('point:'+l,pt.label,'History',date(pt.date))).join(''):info('まだ復元ポイントはありません。')));break
 case 'point':reviewFile(validate(pack('backup',points[id].state),'backup'));break
 case 'erasehistory':confirmAction('購入履歴をすべて削除','よく買う商品の集計も消えます。商品と買い物リストは残ります。','すべて削除',()=>{s.history=[];refresh(1)});break
 case 'help':help();break
 case 'storeMenu':storeMenu();break
 case 'dataInfo':dataInfo();break
 case 'reload':location.reload();break
 case 'checkupdate':checkUpdate();break
 case 'update':confirmAction('最新版に更新','リストを保存してからアプリを再読み込みします。','再読み込みして更新',applyUpdate);break
 }
}
document.addEventListener('click',e=>{
 if(importing)return
 const el=e.target.closest('[data-act]')
 if(el&&!el.disabled){
  $('#toast').classList.remove('visible')
  act(el.dataset.act)
 }
})
let registration,requestedUpdate=false,checking=false,lastCheck=0
function showUpdate(){
 const visible=waiting&&!session().active&&!picker&&!editor&&!sheet.open
 const notice=root.querySelector('.update')
 if(!visible){notice?.remove();return}
 if(!notice)root.insertAdjacentHTML('afterbegin',btn('update','最新版に更新','RefreshCw','update'))
}
function trackUpdate(){
 waiting=registration.waiting&&navigator.serviceWorker.controller?registration.waiting:null
 showUpdate()
}
function watchInstall(){
 const worker=registration.installing
 if(!worker)return
 worker.addEventListener('statechange',()=>{
  if(worker.state==='installed'||worker.state==='redundant')trackUpdate()
  if(worker.state==='redundant'&&!registration.waiting&&!document.hidden&&!sheet.open&&!session().active){
   toast('更新の準備に失敗しました。現在の版を引き続き使えます')
  }
 })
}
async function applyUpdate(){
 if(requestedUpdate)return
 try{await persist()}catch{return}
 const worker=registration?.waiting
 if(!worker){location.reload();return}
 requestedUpdate=true
 root.inert=true
 worker.postMessage('upgrade')
 setTimeout(()=>{
  if(!requestedUpdate)return
  root.inert=false
  requestedUpdate=false
  trackUpdate()
  toast('更新を完了できませんでした。設定からもう一度確認してください')
 },10000)
}
// Row heights change between the regular and compact lists. Preserve the
// first visible row within the scrollport, not its absolute scrollTop.
let entryTransition=0
function setEntryMode(open,form){
 if(!form.isConnected)return
 const list=$('#mainScroll'),top=list.getBoundingClientRect().top
 const anchor=list.scrollTop>0&&Array.from(list.querySelectorAll('.item,.sectionhead'))
  .find(row=>row.getBoundingClientRect().bottom>top)
 const offset=anchor?anchor.getBoundingClientRect().top-top:0
 const v=window.visualViewport
 const token=++entryTransition
 function release(){
  root.style.removeProperty('--opening-limit')
  list.style.removeProperty('--opening-space')
 }
 release()
 // A focused field near the lower edge can pan Safari before the first
 // visualViewport resize. Don't let the collapsing toolbar push it down.
 if(open&&v&&Math.abs(v.scale-1)<.01){
  const bottom=form.getBoundingClientRect().bottom-v.offsetTop
  if(bottom>0&&bottom<v.height)root.style.setProperty('--opening-limit',bottom+8+'px')
 }
 if(!open)$('#suggest').replaceChildren()
 root.classList.toggle('entering',open)
 fitKeyboard()
 if(anchor){
  const rect=anchor.getBoundingClientRect()
  const target=Math.max(offset,1-rect.height)
  const position=list.scrollTop+rect.top-list.getBoundingClientRect().top-target
  // Until the keyboard arrives the short rows can temporarily all fit.
  // Give the list enough room to retain its old leading item in that gap.
  const missing=position+list.clientHeight-list.scrollHeight
  if(open&&v&&missing>0)list.style.setProperty('--opening-space',Math.ceil(missing)+'px')
  list.scrollTop=position
 }
 // iOS can change the visual viewport after its last resize or scroll event.
 // Sample only through this transition. Don't override user scrolling.
 if(!v)return
 const until=performance.now()+650
 let last=''
 function follow(now){
  if(token!==entryTransition||!form.isConnected)return
  const size=[v.height,v.offsetTop,v.scale,innerHeight].join('/')
  if(size!==last){last=size;fitKeyboard()}
  if(now<until)requestAnimationFrame(follow)
  else release()
 }
 requestAnimationFrame(follow)
}
function fitKeyboard(){
 const v=window.visualViewport
 if(!v)return
 const gap=Math.max(innerHeight,document.documentElement.clientHeight)-v.height
 const active=gap>110&&Math.abs(v.scale-1)<.01
 const root=document.documentElement
 root.classList.toggle('keyboard',active)
 root.classList.toggle('short-keyboard-view',v.height<360)
 if(Math.abs(v.scale-1)>=.01)return
 root.style.setProperty('--visible',v.height+'px')
 root.style.setProperty('--offset',Math.max(0,v.offsetTop)+'px')
 root.style.setProperty('--keyboard',Math.max(0,gap-v.offsetTop)+'px')
}
async function checkUpdate(manual=true,force=false){
 if(!registration){if(manual)toast('更新を確認できません。オンラインで再読み込みしてください');return}
 trackUpdate()
 if(waiting){if(manual)toast(session().active?'買い物の終了後に更新できます':'最新版の準備ができました');return}
 if(checking||registration.installing){if(manual)toast('更新を確認しています');return}
 if(!manual&&(document.hidden||(!force&&Date.now()-lastCheck<60000)))return
 if(!navigator.onLine){if(manual)toast('オフラインです。通信が戻ると自動で確認します');return}
 checking=true
 lastCheck=Date.now()
 try{
  await registration.update()
  trackUpdate()
  if(manual)toast(waiting?'最新版の準備ができました':registration.installing?'更新を準備しています':'現在の版が最新です')
 }catch{if(manual)toast('更新を確認できませんでした。通信状態をご確認ください')}
 finally{checking=false}
}
async function init(){
 window.addEventListener('resize',fitKeyboard)
 window.visualViewport?.addEventListener('resize',fitKeyboard)
 window.visualViewport?.addEventListener('scroll',fitKeyboard)
 s=await load()
 tab=session().active?'shopping':'list'
 // Build the location index before resolving a resumed selection.
 if(active()&&getItem(session().selected)){
  z=zones(s)
  const area=zoneOf(getItem(session().selected))
  if(area)expanded.add(area.s.f)
 }
 s.prefs.rotation='fixed'
 render()
 document.addEventListener('visibilitychange',()=>{if(document.hidden)persist();else checkUpdate(false)})
 window.addEventListener('beforeunload',e=>{
  if(editor&&!editor.saving&&(changesIn('shelves').length||changesIn('products').length)){
   e.preventDefault();e.returnValue=true
  }
 })
 sheet.addEventListener('close',showUpdate)
 sheet.addEventListener('cancel',e=>{
  const back=sheet.querySelector('.adjustConfirm [data-act=backAdjust]')
  if(back){e.preventDefault();back.click();return}
  if(detailReturn&&!picker){e.preventDefault();resumeDetail()}
 })
 window.addEventListener('pagehide',()=>persist())
 if(!('serviceWorker' in navigator))return
 navigator.serviceWorker.addEventListener('controllerchange',()=>{
  showOfflineState()
  if(requestedUpdate)location.reload()
  else if(waiting){waiting=null;$('.update')?.remove();toast('更新されました。入力を終えてから再読み込みしてください')}
 })
 try{
 registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
 registration.addEventListener('updatefound',watchInstall)
 watchInstall()
 checkUpdate(false,true)
 window.addEventListener('pageshow',()=>checkUpdate(false))
 window.addEventListener('online',()=>checkUpdate(false,true))
 setInterval(()=>checkUpdate(false),30*60*1000)
 }catch{toast('オフライン準備ができませんでした')}
}
init().catch(err=>{console.error(err);if($('#boot'))$('#boot').textContent='保存領域を確認できません。データを消去せず、再読み込みしてください。'})

