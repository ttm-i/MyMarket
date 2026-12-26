import {esc,icon} from './ui.js'
const rad=x=>x*Math.PI/180
const rotate=([x,y],a)=>[Math.cos(rad(a))*x-Math.sin(rad(a))*y,Math.sin(rad(a))*x+Math.cos(rad(a))*y]
const shifted=(p,q)=>[p[0]+q[0],p[1]+q[1]]
const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k)
const svgPoints=arr=>arr.map(p=>p.join(',')).join(' ')
const polygon=(poly,klass,extra='')=>'<polygon points="'+svgPoints(poly)+'" class="'+klass+'" '+extra+'/>'
const rect=([x,y,r,b])=>[[x,y],[r,y],[r,b],[x,b]]
const at=([x,y])=>'translate('+x+' '+y+')'
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const caption=(t,x=0,y=0)=>'<text x="'+x+'" y="'+y+'">'+esc(t)+'</text>'
const symbols={ev:'ArrowDownUp',escalator:'MoveUp',stairs:'ArrowUpFromLine',coffee:'Coffee',cake:'CakeSlice',scan:'ScanLine',in:'ArrowDown',wc:'UserRound'}
function mark([x,y,kind,label],sc,angle){
 const special=['in','scan','zone'].includes(kind)
 const signs={
  stairs:'<path d="M2 20h6v-6h6V8h7M3 11l8-8M5 3h6v6"/>',
  escalator:'<circle cx="8" cy="5" r="1.4" fill="currentColor"/><path d="M8 9v5M3 15h4l9-9h4a2 2 0 0 1 0 4h-3l-9 9H3a2 2 0 0 1 0-4Z"/>',
  ev:'<path d="M6 7V2m-3 3 3-3 3 3m9-3v5m-3-3 3 3 3-3M4 10h16v11H4zM12 10v11"/>',
  wc:'<circle cx="6" cy="4" r="1.3"/><circle cx="18" cy="4" r="1.3"/><path d="M3 14V8h6v6m-4-3v10m2-10v10M17 8l-3 8h8l-3-8zM17 17v4m2-4v4"/>'
 }
 const symbol=signs[kind]?'<g transform="translate(-8 -8) scale(.67)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+signs[kind]+'</g>':kind==='register'?caption('¥',0,1):kind==='zone'?'':'<g transform="translate(-8 -8) rotate('+(kind==='escalator'?45:0)+' 8 8)">'+icon(symbols[kind],16)+'</g>'
 return '<g class="fixture '+(special?'strong':'')+'" transform="translate('+x+' '+y+') rotate('+(-angle)+') scale('+1/sc+')"><title>'+esc(label)+'</title>'+symbol+
 ((special||sc>.85)?caption(label,0,kind==='zone'?0:15):'')+'</g>'
}
export function shapes(s){
 const w=s.w/2,h=s.h/2,e=Math.min(s.w*.48,s.h*.21)
 const base=s.double?[
  [-w,-h+e,0,h-e],[0,-h+e,w,h-e],[-w,-h,w,-h+e],[-w,h-e,w,h]
 ]:[[-w,-h,w,h]]
 return s.faces.flatMap((face,j)=>{
  let start=0
  return face.parts.map((part,i)=>{
   let [a,b,c,d]=s.corners||rect(base[j])
   if(j>1)[a,b,c,d]=[a,d,c,b]
   const poly=[mix(a,d,start),mix(b,c,start),mix(b,c,part.end),mix(a,d,part.end)].map(p=>shifted(rotate(p,s.angle),[s.x,s.y]))
   start=part.end
   return {poly,part,i,face,center:mix(poly[0],poly[2],.5)}
  })
 })
}
export function diagram(s,highlight){
 const all=shapes(s),xs=all.flatMap(a=>a.poly.map(p=>p[0])),ys=all.flatMap(a=>a.poly.map(p=>p[1]))
 const l=Math.min(...xs),u=Math.min(...ys),w=Math.max(...xs)-l,h=Math.max(...ys)-u
 const size=Math.max(w,h)*.066
 return '<svg class="detail" viewBox="'+[l-size,u-size,w+2*size,h+2*size].join(' ')+'">'+all.map(({poly,part,center},i)=>
 polygon(poly,'place '+(part.id===highlight?'selected':''),'data-act="zone:'+part.id+'"')+'<g transform="'+at(center)+' scale('+size/12+')">'+caption(i+1)+'</g>').join('')+'</svg>'
}
let angle=0,instance=null,listening=false
export function stopRotation(){angle=0;instance=null}
export async function enableRotation(mode,offset,callback){
 if(!window.DeviceOrientationEvent)throw Error('この端末は方位センサーに対応していません')
 if(DeviceOrientationEvent.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted')throw Error('センサーが許可されませんでした')
 instance={mode,offset,callback,last:0,received:false}
 const target=instance
 setTimeout(()=>{if(instance===target&&!target.received){stopRotation();callback(false)}},4500)
 if(listening)return
 listening=true
 window.addEventListener('deviceorientation',e=>{
  if(!instance||document.hidden||document.querySelector('dialog[open]'))return
  const heading=e.webkitCompassHeading??(e.absolute&&Number.isFinite(e.alpha)?360-e.alpha:NaN)
  if(!Number.isFinite(heading)||heading<0||e.webkitCompassAccuracy<0||e.webkitCompassAccuracy>40)return
  if(Date.now()-instance.last<120)return
  instance.received=true;instance.last=Date.now()
  const delta=((instance.offset-heading-angle)%360+540)%360-180
  if(Math.abs(delta)<(instance.mode==='step'?52:3))return
  angle+=instance.mode==='step'?Math.round(delta/90)*90:delta*.45
  instance.callback(true)
 })
}
// Fit once for every possible heading. The unrotated bounds sweep a circle
// around mid; quarter turns only swap the two sides. Leave room for pins.
export function mapFit(width,height,w,h,mode){
 const fixed=Math.min((width-40)/(w+38),(height-42)/(h+54))
 const span=mode==='smooth'?Math.hypot(w,h):mode==='step'?Math.max(w,h):0
 return Math.max(.02,span?Math.min(fixed,(Math.min(width,height)-28)/span):fixed)
}
// Product labels follow the same deduplicated, pending items as the number.
export function markerText(rows,selected){
 const names=rows.slice().sort((a,b)=>Number(b.id===selected)-Number(a.id===selected)).map(i=>i.name)
 const shorten=(v,n)=>[...v].length<=n?v:[...v].slice(0,n-1).join('')+'…'
 if(names.length>2)return shorten(names[0],10)+' ほか'+(names.length-1)+'品'
 return names.map(n=>shorten(n,names.length===2?9:16)).join('・')
}
export function renderMap(el,ctx){
 const {state,floor,groups,choose,onSave}=ctx
 const sess=state.session,shopping=ctx.mode==='shopping',genre=ctx.mode==='genre'
 const genreReadout=genre?document.createElement('div'):null
 if(genre){
  genreReadout.className='genreReadout'
  genreReadout.setAttribute('role','status')
  el.after(genreReadout)
 }
 const xs=floor.outline.map(p=>p[0]),ys=floor.outline.map(p=>p[1])
 const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y
 const mid=[x+w/2,y+h/2]
 const shelves=state.shelves.filter(s=>s.f===floor.n).map(s=>({s,areas:shapes(s)}))
 const view=sess.views[floor.n]??={center:[...mid],zoom:1}
 let sc,origin,transform,frame,rot=0,flight,target,genreSpot,markerCenters=[]
 // Resizing the list should reveal more or less of the same map at the
 // same scale. Full view explicitly fits the newly available space.
 function holdScale(){
  if(view.fitWidth!==el.clientWidth){
   view.fitWidth=el.clientWidth
   view.fitHeight=el.clientHeight
  }
 }
 function clearGenre(){
  if(!genreSpot)return
  genreSpot=null
  genreReadout.textContent=''
  el.querySelector('.genreSelected')?.classList.remove('genreSelected')
 }
 const screen=p=>shifted(rotate([(p[0]-view.center[0])*sc,(p[1]-view.center[1])*sc],rot),origin)
 const world=p=>shifted(rotate([(p[0]-origin[0])/sc,(p[1]-origin[1])/sc],-rot),view.center)
 const pointers=new Map()
 function draw(){
  if(!el.isConnected||!el.clientWidth||!el.clientHeight)return
  if(!pointers.size)rot=ctx.edit?0:angle
  origin=[el.clientWidth/2,el.clientHeight/2]
  const height=view.fitWidth===el.clientWidth&&Number.isFinite(view.fitHeight)?view.fitHeight:el.clientHeight
  sc=mapFit(el.clientWidth,height,w,h,ctx.edit?'fixed':instance?.mode)*view.zoom
  transform=at(origin)+' rotate('+rot+') scale('+sc+') translate('+(-view.center[0])+' '+(-view.center[1])+')'
  let out=polygon(floor.outline,'outer')+floor.walls.map(ps=>'<polyline class="wall" points="'+svgPoints(ps)+'"/>').join('')+floor.boxes.map(b=>polygon(rect(b),'box')).join('')
  const labels=[],markers=[]
  for(const {s,areas} of shelves){
   let pending=[]
   for(const {poly,part,center} of areas){
    const list=groups.get(part.id)||[],todo=list.filter(i=>i.status==='todo'),focus=shopping?part.id===sess.spot&&list.some(i=>i.id===sess.selected):list.some(i=>i.id===sess.selected)
    const highlight=part.id===ctx.highlight||ctx.otherPins?.includes(part.id)
    out+=polygon(poly,'place '+(shopping&&ctx.filtered?.includes(part.id)&&!sess.selected?'filtered ':'')+(ctx.edit?s.double?'yellow':'green':'')+' '+(part.id===genreSpot?'genreSelected':focus||highlight?'selected':todo.length?'wanted':list.length?'taken':''),'data-zone="'+part.id+'"')
    if(list.length||highlight)pending.push({part,center,list,todo,focus:focus||highlight})
    else if(part.tags&&(genre&&part.id!==genreSpot||!shopping&&!genre&&state.prefs.tags&&sc*Math.max(...[dist(poly[0],poly[1]),dist(poly[0],poly[3])])>63&&view.zoom>=2&&sc*Math.min(dist(poly[0],poly[1]),dist(poly[0],poly[3]))>=14)){
     const a=screen(center)
     labels.push({x:a[0],y:a[1],name:part.tags,category:true,zone:part.id})
    }
   }
   if(ctx.edit&&!pending.length)labels.push({x:screen([s.x,s.y])[0],y:screen([s.x,s.y])[1],name:String(s.no),category:true})
   for(const p of pending){
    const pt=screen(p.center)
    const near=markers.find(m=>dist(m.pt,pt)<27&&m.s.id===s.id)
    if(near){near.list.push(...p.list.filter(i=>!near.list.some(other=>other.id===i.id)));near.ids.push(p.part.id);if(p.focus)near.pt=pt;near.focus||=p.focus}
    else markers.push({pt,s,list:[...p.list],ids:[p.part.id],focus:p.focus})
   }
  }
  out+=floor.marks.map(m=>mark(m,sc,rot)).join('')
  let overlay=''
  const occupied=[]
  markerCenters=markers
  // Keep the original hit area while revealing the shelf in overview.
  const compact=shopping?Math.max(0,1-(view.zoom-1)/.9):0
  for(const m of markers){
   const [x,y]=m.pt,todo=m.list.filter(i=>i.status==='todo')
   const str=todo.length||(!m.list.length?'•':'✓')
   const radius=13-compact*(String(str).length>1?2:3.5)
   const fill=m.focus?'#006a64':todo.length?compact?'#ae4300':'#ce590e':'#198361'
   occupied.push([x-radius-1,y-radius-1,x+radius+1,y+radius+1])
   overlay+='<g data-marker="'+m.ids.join(',')+'" class="marker '+(m.focus?'focus':'')+'" transform="'+at(m.pt)+'">'+
    '<circle r="18" fill="transparent"/><circle r="'+radius+'" fill="'+fill+'" fill-opacity="'+(1-.13*compact)+'" style="stroke-width:'+(2-compact*.8)+'"/>'+
    '<text y="1" style="font-size:'+(14-2*compact)+'px">'+esc(str)+'</text></g>'
   if(view.zoom>=1.9||m.focus){
    const name=shopping?markerText(todo,sess.selected):
     m.list.filter(i=>m.focus||i.status==='todo').map(i=>i.name).join('・')||ctx.caption||''
    labels.unshift({x,y,name,focus:m.focus})
   }
  }
  let texts=''
  if(shopping)labels.sort((a,b)=>Number(b.focus)-Number(a.focus))
  for(const l of labels){
   if(!l.name||l.x<0||l.x>el.clientWidth||l.y<0||l.y>el.clientHeight)continue
   const t=!shopping&&l.name.length>14?l.name.slice(0,13)+'…':l.name
   const width=[...t].length*12+10,hh=10
   const {x,y}=l
   for(let [a,b] of l.category?[[x,y]]:[[x,y-27],[x,y+27],[x+width/2+16,y],[x-width/2-16,y],[x,y-49],[x,y+49]]){
    a=Math.max(width/2+2,Math.min(el.clientWidth-width/2-2,a))
    const left=a-width/2,right=a+width/2
    if(b<hh||b+hh>el.clientHeight||occupied.some(([x0,y0,x1,y1])=>left<x1&&right>x0&&b+hh>y0&&b-hh<y1))continue
    occupied.push([left,b-hh,right,b+hh])
    texts+='<g '+(genre?'data-genre="'+l.zone+'" ':'')+'class="caption '+(l.category?'genre':'')+'"><rect x="'+left+'" y="'+(b-hh)+'" width="'+width+'" height="20" rx="5"/>'+caption(t,a,b+1)+'</g>'
    break
   }
  }
  el.innerHTML='<svg class="floor" aria-label="'+floor.n+'階の棚配置"><g transform="'+transform+'">'+out+'</g>'+texts+overlay+'</svg>'
 }
 function stopFlight(){
  cancelAnimationFrame(flight)
  target=null
 }
 function fly(id,zoomTo,animate){
  const part=shelves.flatMap(sh=>sh.areas).find(a=>a.part.id===id)
  if(!part)return
  stopFlight()
  target=zoomTo
  const from=view.center,initial=view.zoom,start=performance.now()
  const move=animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches
  function step(now){
   const t=move?Math.min(1,Math.max(0,(now-start)/240)):1
   const k=t*t*(3-2*t)
   view.center=mix(from,part.center,k)
   view.zoom=initial+(zoomTo-initial)*k
   draw()
   if(t<1)flight=requestAnimationFrame(step)
   else{target=null;onSave()}
  }
  step(start)
 }
 function inspectGenre(id,zoom){
  const area=shelves.flatMap(sh=>sh.areas).find(a=>a.part.id===id)
  if(!area)return
  const repeat=id===genreSpot
  genreSpot=id
  genreReadout.textContent=area.part.tags||'ジャンル未登録'
  genreReadout.scrollTop=0
  fly(id,repeat?Math.min(16,zoom*1.6):zoom,true)
 }
 function zoom(k,center=origin,old=center){
  stopFlight()
  clearGenre()
  const before=world(old)
  view.zoom=Math.max(1,Math.min(16,view.zoom*k))
  const delta=rotate([(origin[0]-center[0])/(sc*k),(origin[1]-center[1])/(sc*k)],-rot)
  view.center=view.zoom===1?[...mid]:shifted(before,delta)
  clamp();draw()
 }
 function clamp(){
  view.center[0]=Math.max(x,Math.min(x+w,view.center[0]))
  view.center[1]=Math.max(y,Math.min(y+h,view.center[1]))
 }
 function focus(id,large){
  for(const {areas,s} of shelves)for(const a of areas)if(a.part.id===id||s.id===id){
   view.center=s.id===id?[s.x,s.y]:a.center;view.zoom=large?5:Math.max(view.zoom,1.6)
   draw();onSave();return
  }
 }
 let tap
 const coords=e=>{const b=el.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]}
 el.onpointerdown=e=>{
  if(!e.isPrimary&&e.pointerType==='mouse')return
  // A quick second tap can land before the last animation has settled.
  const zoom=target??view.zoom
  stopFlight()
  const pt=coords(e)
  tap=pointers.size?null:{pt,zoom,zone:e.target.closest('[data-genre]')?.dataset.genre||e.target.closest('[data-zone]')?.dataset.zone,marker:e.target.closest('[data-marker]')?.dataset.marker}
  if(tap?.marker&&shopping){
   // Adjacent transparent hit targets can overlap. Prefer the closest dot.
   const nearest=markerCenters.reduce((a,b)=>dist(a.pt,pt)<=dist(b.pt,pt)?a:b)
   tap.marker=nearest.ids.join(',')
  }
  pointers.set(e.pointerId,pt);el.setPointerCapture(e.pointerId)
 }
 el.onpointermove=e=>{
  if(!pointers.has(e.pointerId))return
  const pt=coords(e),old=pointers.get(e.pointerId)
  if(tap&&dist(tap.pt,pt)<5)return
  clearGenre();tap=null;pointers.set(e.pointerId,pt)
  if(pointers.size===1){view.center=shifted(view.center,rotate([(old[0]-pt[0])/sc,(old[1]-pt[1])/sc],-rot));clamp();draw()}
  if(pointers.size===2){
   const other=[...pointers].find(([id])=>id!==e.pointerId)[1]
   const a=dist(old,other),b=dist(pt,other)
   if(a>3&&b>3)zoom(b/a,mix(pt,other,.5),mix(old,other,.5))
  }
 }
 el.onpointerup=el.onpointercancel=e=>{
  pointers.delete(e.pointerId)
  if(tap&&e.type==='pointerup'){
   if(genre){
    if(tap.zone)inspectGenre(tap.zone,tap.zoom)
    else clearGenre()
   }else if(tap.marker)choose(tap.marker.split(','),tap.zoom)
   else if(!shopping){
    if(tap.zone)choose([tap.zone])
    else if(view.zoom<1.8)zoom(2,origin,tap.pt)
   }
  }
  tap=null
  if(!pointers.size){
   if(!ctx.edit&&rot!==angle)draw()
   onSave()
  }
 }
 el.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?.83:1.2,coords(e));onSave()}
 const observer=new ResizeObserver(()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)})
 observer.observe(el);draw()
 return {focus,fly,holdScale,targetZoom:()=>target??view.zoom,
  redraw:()=>{if(!pointers.size)draw()},
  destroy:()=>{stopFlight();cancelAnimationFrame(frame);observer.disconnect();genreReadout?.remove()},
  adjust:k=>{
   // Keep the inspected shelf and its full name together during button zooms.
   const next=(target??view.zoom)*k
   if(genreSpot&&next>1)return fly(genreSpot,Math.min(16,next),false)
   stopFlight();clearGenre()
   if(!k){delete view.fitWidth;delete view.fitHeight;view.zoom=1;view.center=[...mid];draw()}
   else zoom(k)
   onSave()
  }
 }
}
