import {partNumber} from './core.js'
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
 return '<svg class="detail" viewBox="'+[l-size,u-size,w+2*size,h+2*size].join(' ')+'">'+
  all.map(({poly,part})=>polygon(poly,'place '+(part.id===highlight?'selected':''),'data-act="zone:'+part.id+'"')).join('')+'</svg>'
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
// Keep the reference floor visible around the group, even for one short shelf.
export function fitLocations(points,width,height,base){
 if(!points.length)return null
 const range=n=>[Math.min(...points.map(p=>p[n])),Math.max(...points.map(p=>p[n]))]
 const [l,r]=range(0),[t,b]=range(1)
 const zoom=Math.max(1,Math.min(1.8,(width-68)/(base*(r-l)||.01),(height-64)/(base*(b-t)||.01)))
 return {center:[(l+r)/2,(t+b)/2],zoom}
}
// Move coincident green pins apart in screen coordinates, keeping a leader
// back to the exact shelf. The selected destination keeps its true center.
function separatePins(markers,spacing,width,height){
 const used=[]
 for(const m of markers.filter(m=>m.focus).sort((a,b)=>b.current-a.current||b.primary-a.primary)){
  const [x,y]=m.pt
  if(x<0||y<0||x>width||y>height)continue
  const nearest=used.reduce((q,v)=>!q||dist(v,m.pt)<dist(q,m.pt)?v:q,null)
  if(nearest&&dist(nearest,m.pt)<spacing){
   // Nudge only as much as necessary, away from the nearest pin first.
   const start=Math.atan2(y-nearest[1],x-nearest[0])
   outer:for(let n=1;n<=3*spacing;n++)for(let j=0;j<12;j++){
    const a=start+(j%2?1:-1)*Math.ceil(j/2)*Math.PI/6,pt=[x+n*Math.cos(a),y+n*Math.sin(a)]
    if(pt[0]<16||pt[1]<16||pt[0]>width-16||pt[1]>height-16||used.some(v=>dist(v,pt)<spacing))continue
    m.anchor=m.pt;m.pt=pt;break outer
   }
  }
  used.push(m.pt)
 }
}
export function renderMap(el,ctx){
 const {state,floor,groups,choose,onSave}=ctx
 const sess=state.session,browsing=!!ctx.browseIds,shopping=ctx.mode==='shopping'||ctx.mode==='list',genre=ctx.mode==='genre'
 const mini=ctx.mode==='preview',picking=ctx.mode==='picker',isolated=mini||picking
 const bubble=genre?document.createElement('div'):null
 const genreReadout=bubble&&document.createElement('div')
 if(bubble){
  bubble.className='genreBubble'
  genreReadout.className='genreReadout'
  genreReadout.setAttribute('role','status')
  bubble.append(genreReadout)
  el.after(bubble)
 }
 const xs=floor.outline.map(p=>p[0]),ys=floor.outline.map(p=>p[1])
 const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y
 const mid=[x+w/2,y+h/2]
 const shelves=state.shelves.filter(s=>s.f===floor.n).map(s=>({s,areas:shapes(s)}))
 const view=sess.views[floor.n]??={center:[...mid],zoom:1}
 const areas=shelves.flatMap(sh=>sh.areas)
 const baseScale=()=>mapFit(el.clientWidth,view.fitWidth===el.clientWidth&&Number.isFinite(view.fitHeight)?view.fitHeight:el.clientHeight,w,h,ctx.edit||isolated?'fixed':instance?.mode)
 let overview=mini,manual=false
 function fitPins(){
  const points=areas.filter(a=>ctx.otherPins?.includes(a.part.id)).map(a=>a.center)
  const fitted=fitLocations(points,el.clientWidth,el.clientHeight,baseScale())
  if(fitted)Object.assign(view,fitted)
 }
 let sc,origin,transform,frame,rot=0,flight,target,markerCenters=[]
 let genreSpot=ctx.guide?.zone,related=new Set(ctx.related)
 function readGenre(){
  if(!genreReadout)return
  const area=genreSpot&&areas.find(a=>a.part.id===genreSpot)
  genreReadout.textContent=area?(!ctx.guide.fromMap&&ctx.guide.name)||area.part.tags||'ジャンル未登録':''
  genreReadout.scrollTop=0
 }
 readGenre()
 // Resizing the list should reveal more or less of the same map at the
 // same scale. Full view explicitly fits the newly available space.
 function holdScale(){
  if(view.fitWidth!==el.clientWidth){
   view.fitWidth=el.clientWidth
   view.fitHeight=el.clientHeight
  }
 }
 function clearGenre(){
  if(!genreReadout||!genreSpot)return
  genreSpot=null
  related.clear()
  ctx.onGenre?.('')
  readGenre();draw()
 }
 const screen=p=>shifted(rotate([(p[0]-view.center[0])*sc,(p[1]-view.center[1])*sc],rot),origin)
 const world=p=>shifted(rotate([(p[0]-origin[0])/sc,(p[1]-origin[1])/sc],-rot),view.center)
 const pointers=new Map()
 // Choose labels for the whole floor, independent of the camera center.
 // A drag only translates their anchors. During a pinch, wait until release to add detail.
 const broad=genre?(floor.areaLabels||[]).map(([x,y,name],i)=>({key:'a'+i,center:[x,y],name})):[]
 const fine=genre?areas.filter(a=>a.part.tags).map(({part,center})=>{
  const chars=[...part.tags]
  return {key:'p'+part.id,zone:part.id,center,name:chars.length>14?chars.slice(0,13).join('')+'…':part.tags}
 }):[]
 const levels=[1,1.5,2.1,3,4.2,6,8.5,12,16]
 let band=-1,layout='',visible=[],added=new Map()
 function layoutGenres(){
  if(pointers.size&&band>=0&&view.zoom>=levels[band]*.94)return
  const initial=band<0
  if(initial)band=0
  while(view.zoom>=levels[band+1])band++
  while(band>0&&view.zoom<levels[band]*.94)band--
  const base=sc/view.zoom,key=[band,base.toFixed(5),rot].join('/')
  if(layout===key)return
  layout=key
  const scale=base*levels[band],wide=band===0&&broad.length
  const all=wide?broad:fine
  const prev=new Set(visible)
  const boxes=[]
  const point=p=>rotate([p[0]*scale,p[1]*scale],rot)
  for(const [x,y,kind,name] of floor.marks){
   const [u,v]=point([x,y])
   const title=scale>.85||['zone','in','scan'].includes(kind)
   const half=title?Math.max(8,[...name].length*5):8
   boxes.push([u-half,v-8,u+half,v+(title&&kind!=='zone'?21:8)])
  }
  // Retain a previously drawn label in preference to a newly eligible one.
  const now=performance.now()
  visible=[]
  const order=[...all].sort((a,b)=>Number(prev.has(b))-Number(prev.has(a)))
  for(const l of order){
   const [x,y]=point(l.center)
   const pad=(wide?1:band<3?6:2)+(prev.has(l)?0:1)
   const dx=[...l.name].length*(wide?6.5:6)+pad,dy=8+pad
   if(boxes.some(([a,b,c,d])=>x+dx>a&&x-dx<c&&y+dy>b&&y-dy<d))continue
   boxes.push([x-dx,y-dy,x+dx,y+dy])
   visible.push(l)
   if(!initial&&!prev.has(l))added.set(l.key,now)
  }
 }
 function genreOverlay(){
  const chosen=genreSpot&&areas.find(a=>a.part.id===genreSpot)
  let leader='',zoneBox,labelBox,lineBox
  if(chosen){
   const [x,y]=screen(chosen.center)
   // Leave the adjoining sections above and below the selection reachable.
   const titleWidth=[...genreReadout.textContent].length*16+24
   const side=titleWidth+48<=origin[0]
   const gap=Math.max(4,Math.min(20,origin[1]-50))
   bubble.classList.toggle('side',side)
   bubble.style.left=x+'px'
   bubble.style.top=(side?y-16:y-gap)+'px'
   bubble.style.setProperty('--room',Math.max(44,origin[1]-gap-3)+'px')
   leader='<path class="genreLeader" d="M '+x+' '+y+(side?' l 21 -16 h 17':' v -'+gap)+'"/>'
   // A short caption can cover another shelf. Only scrollable captions
   // need to intercept touches, otherwise the shelf underneath wins.
   genreReadout.classList.toggle('scrollable',genreReadout.scrollHeight>genreReadout.clientHeight+1)
   if(!ctx.guide.fromMap)return leader
   // Suppress collisions without moving any of the remaining labels.
   const w=bubble.offsetWidth,h=bubble.offsetHeight
   const left=side?x+36:x-w/2,top=side?y-16-h/2:y-gap-h
   labelBox=[left-3,top-3,left+w+3,top+h+3]
   lineBox=side?[x-2,y-18,x+36,y+2]:[x-2,y-gap,x+2,y]
   const corners=chosen.poly.map(screen),xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1])
   zoneBox=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]
  }
  layoutGenres()
  const now=performance.now()
  return leader+visible.map(l=>{
   const [x,y]=screen(l.center),width=[...l.name].length*12+6
   if(chosen){
    const overlaps=([a,b,c,d])=>x+width/2>a&&x-width/2<c&&y+10>b&&y-10<d
    if(l.zone===genreSpot||overlaps(labelBox)||overlaps(zoneBox)||overlaps(lineBox))return ''
   }
   const age=now-added.get(l.key)
   const fade=age<140?' style="animation:genreIn 140ms ease-out -'+age+'ms"':''
   const hit=l.zone?'<rect x="'+(-width/2)+'" y="-10" width="'+width+'" height="20"/>':''
   return '<g '+(l.zone?'data-genre="'+l.zone+'"':'data-area=""')+' class="caption genre anchored" transform="'+at([x,y])+'"'+fade+'>'+hit+caption(l.name,0,1)+'</g>'
  }).join('')
 }
 function draw(){
  if(!el.isConnected||!el.clientWidth||!el.clientHeight)return
  if(!pointers.size)rot=ctx.edit||isolated?0:angle
  origin=[el.clientWidth/2,el.clientHeight/2]
  if(mini){
   if(overview)fitPins()
   el.classList.toggle('pannable',manual&&view.zoom>1)
  }
  sc=baseScale()*view.zoom
  transform=at(origin)+' rotate('+rot+') scale('+sc+') translate('+(-view.center[0])+' '+(-view.center[1])+')'
  let out=polygon(floor.outline,'outer')+floor.walls.map(ps=>'<polyline class="wall" points="'+svgPoints(ps)+'"/>').join('')+floor.boxes.map(b=>polygon(rect(b),'box')).join('')
  const labels=[],markers=[]
  for(const {s,areas} of shelves){
   let pending=[]
   const picked=ctx.edit&&areas.find(a=>a.part.id===ctx.browseIds?.[0])
   for(const {poly,part,center,face,i} of areas){
    const list=groups.get(part.id)||[],todo=list.filter(i=>i.status==='todo')
    const current=part.id===ctx.highlight,highlight=current||ctx.otherPins?.includes(part.id)
    const focus=!!highlight||list.some(i=>i.id===sess.selected)
    const selected=ctx.candidate===part.id?'candidate':part.id===genreSpot?'genreSelected':related.has(part.id)?'genreRelated':focus?'selected':todo.length?'wanted':list.length?'taken':''
    out+=polygon(poly,'place '+(picked?'onShelf ':'')+(ctx.browseIds?.includes(part.id)?'browsed ':'')+(shopping&&ctx.filtered?.includes(part.id)&&!sess.selected?'filtered ':'')+(ctx.edit?s.double?'yellow':'green':'')+' '+selected,'data-zone="'+part.id+'"')
    if(list.length||highlight)pending.push({part,center,list,focus,current,primary:focus&&ctx.otherPins?.length>1&&part.id===ctx.otherPins[0]})
    else if(picked&&picked.face===face&&face.parts.length>1){
     const [x,y]=screen(center)
     const current=picked.part===part
     if(current||Math.min(dist(poly[0],poly[1]),dist(poly[0],poly[3]))*sc>17){
      const label={x,y,name:String(partNumber(face,i)),category:true,number:true,current}
      if(current)labels.unshift(label)
      else labels.push(label)
     }
    }
    else if(part.tags&&(!browsing||ctx.edit)&&!mini&&!shopping&&!genre&&(picking||ctx.edit?ctx.tags:state.prefs.tags)&&sc*Math.max(...[dist(poly[0],poly[1]),dist(poly[0],poly[3])])>63&&view.zoom>=2&&sc*Math.min(dist(poly[0],poly[1]),dist(poly[0],poly[3]))>=14){
     const a=screen(center)
     labels.push({x:a[0],y:a[1],name:part.tags,category:true,zone:part.id})
    }
   }
   if(ctx.edit&&!picked&&!pending.length)labels.push({x:screen([s.x,s.y])[0],y:screen([s.x,s.y])[1],name:String(s.no),category:true})
   for(const p of pending){
    const pt=screen(p.center)
    const near=markers.find(m=>dist(m.pt,pt)<27&&m.s.id===s.id&&!(m.focus&&p.focus))
    if(near){
     near.list.push(...p.list.filter(i=>!near.list.some(other=>other.id===i.id)))
     near.ids.push(p.part.id)
     if(p.focus)Object.assign(near,{pt,focus:true,current:p.current,primary:p.primary})
    }else markers.push({pt,s,list:[...p.list],ids:[p.part.id],focus:p.focus,current:p.current,primary:p.primary})
   }
  }
  out+=floor.marks.map(m=>mark(m,sc,rot)).join('')
  let overlay=''
  const occupied=[]
  markerCenters=markers
  // Keep the original hit area while revealing the shelf in overview.
  const compact=shopping?Math.max(0,1-(view.zoom-1)/.9):0
  separatePins(markers,mini?20:picking?25:31-6*compact,el.clientWidth,el.clientHeight)
  for(const m of markers)if(m.anchor)overlay+='<line x1="'+m.anchor[0]+'" y1="'+m.anchor[1]+'" x2="'+m.pt[0]+'" y2="'+m.pt[1]+'" stroke="#00675d" stroke-width="1.6" pointer-events="none"/>'
  for(const m of markers){
   const [x,y]=m.pt,todo=m.list.filter(i=>i.status==='todo')
   const str=isolated?'':todo.length||(!m.list.length?'•':'✓')
   const radius=mini?7.5:picking?10:13-compact*(String(str).length>1?2:3.5)
   const fill=m.focus?'#006a64':todo.length?compact?'#ae4300':'#ce590e':'#198361'
   const outer=radius+(m.primary?4:1)
   occupied.push([x-outer,y-outer,x+outer,y+outer])
   overlay+='<g data-marker="'+m.ids.join(',')+'" class="marker'+(m.focus?' focus':'')+(m.primary?' mainPin':'')+(m.current?' currentPin':'')+'" transform="'+at(m.pt)+'">'+
    '<circle r="18" fill="transparent"/>'+
    (m.primary?'<circle r="'+(radius+2.5)+'" fill="white" stroke="#006a64" stroke-width="2"/>':'')+
    '<circle r="'+radius+'" fill="'+fill+'" fill-opacity="'+(m.focus?1:1-.13*compact)+'" style="stroke-width:'+(2-compact*.8)+'"/>'+
    (str?'<text y="1" style="font-size:'+(14-2*compact)+'px">'+esc(str)+'</text>':'')+'</g>'
   if(!isolated&&(view.zoom>=1.9||m.current||m.focus&&!shopping)){
    const name=shopping?markerText(todo,sess.selected):
     m.list.filter(i=>m.focus||i.status==='todo').map(i=>i.name).join('・')||ctx.caption||''
    labels.unshift({x,y,name,focus:m.current||m.focus&&!shopping})
   }
  }
  let texts=''
  if(genre)texts=genreOverlay()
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
    texts+='<g class="caption '+(l.current?'sectionNumber':l.number?'partNumber':l.category?'genre':'')+'"><rect x="'+left+'" y="'+(b-hh)+'" width="'+width+'" height="20" rx="5"/>'+caption(t,a,b+1)+'</g>'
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
  const part=areas.find(a=>a.part.id===id)
  if(!part)return
  stopFlight()
  if(mini){overview=false;manual=true}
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
  const area=areas.find(a=>a.part.id===id)
  if(!area)return
  const repeat=id===genreSpot
  genreSpot=id
  related=new Set(ctx.onGenre?.(id))
  readGenre()
  fly(id,repeat?Math.min(16,zoom*1.6):zoom,true)
 }
 function zoom(k,center=origin,old=center){
  stopFlight()
  if(mini){overview=false;manual=true}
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
  let zone=e.target.closest('[data-zone]')?.dataset.zone
  const label=e.target.closest('[data-genre]')
  if(label){
   // Let the text extend a small target into the aisle, never over another section.
   const under=document.elementsFromPoint(e.clientX,e.clientY).find(node=>node.hasAttribute('data-zone')&&el.contains(node))
   zone=under?.dataset.zone||label.dataset.genre
  }
  tap=pointers.size?null:{pt,zoom,zone,marker:e.target.closest('[data-marker]')?.dataset.marker}
  if(tap?.marker&&(shopping||isolated)){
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
  tap=null;pointers.set(e.pointerId,pt)
  if(mini&&pointers.size===1&&!el.classList.contains('pannable')&&!el.closest('.viewLocations'))return
  if(mini)overview=false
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
   if(browsing&&(!genre||ctx.browseIds.length)){
    if(genre&&!tap.zone)clearGenre()
    choose(tap.marker?tap.marker.split(','):tap.zone?[tap.zone]:[],tap.zoom)
   }
   else if(genre){
    if(tap.zone)inspectGenre(tap.zone,tap.zoom)
    else clearGenre()
   }else if(tap.marker)choose(tap.marker.split(','),tap.zoom)
   else if(picking)choose(tap.zone?[tap.zone]:[],tap.zoom)
   else if(!shopping&&!mini){
    if(tap.zone)choose([tap.zone])
    else if(view.zoom<1.8)zoom(2,origin,tap.pt)
   }
  }
  tap=null
  if(!pointers.size){
   if(genre||!ctx.edit&&!isolated&&rot!==angle)draw()
   onSave()
  }
 }
 el.onwheel=e=>{if(mini&&!e.ctrlKey)return;e.preventDefault();zoom(e.deltaY>0?.83:1.2,coords(e));onSave()}
 const observer=new ResizeObserver(()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)})
 observer.observe(el);draw()
 return {focus,fly,holdScale,targetZoom:()=>target??view.zoom,
  redraw:()=>{if(!pointers.size)draw()},
  settle:()=>{if(genreSpot&&target)fly(genreSpot,target,false)},
  setPins:(options)=>{
   Object.assign(ctx,options)
   if(genre){
    genreSpot=ctx.guide.zone
    related=new Set(ctx.related)
    readGenre()
   }
   draw()
  },
  destroy:()=>{stopFlight();cancelAnimationFrame(frame);observer.disconnect();bubble?.remove()},
  adjust:k=>{
   // Keep the inspected shelf and its full name together during button zooms.
   const next=(target??view.zoom)*k
   if(ctx.browseIds?.length&&next>1)return fly(ctx.browseIds[0],Math.min(16,next),false)
   if(genreSpot&&next>1)return fly(genreSpot,Math.min(16,next),false)
   stopFlight()
   if(!k&&!ctx.browseIds?.length)clearGenre()
   if(!k){manual=false;overview=false;delete view.fitWidth;delete view.fitHeight;view.zoom=1;view.center=[...mid];draw()}
   else zoom(k)
   onSave()
  }
 }
}
