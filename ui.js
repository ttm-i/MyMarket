import {icons} from './icons.js'
export const $=s=>document.querySelector(s)
export const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
export const icon=(key,size=21)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+(icons[key]||icons.Info).map(([t,a])=>'<'+t+' '+Object.entries(a).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>'
export const btn=(act,label,ic,cls='',extra='')=>'<button type="button" class="'+cls+'" data-act="'+esc(act)+'" '+extra+' aria-label="'+esc(label)+'">'+(ic?icon(ic):'')+(cls.split(' ').includes('square')?'':esc(label))+'</button>'
export const square=(act,label,ic)=>btn(act,label,ic,'square')
export const input=(label,key,val='',extra='')=>'<label class="field">'+esc(label)+'<input name="'+key+'" value="'+esc(val)+'" maxlength="300" autocomplete="off" '+extra+'></label>'
export const submit=(label)=>'<button class="primary wide" type="submit">'+esc(label)+'</button>'
export const empty=(text,ic='Search')=>'<div class="empty">'+icon(ic,32)+'<p>'+esc(text)+'</p></div>'
export const date=t=>t?new Date(t).toLocaleString('ja-JP',{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'記録なし'
export const info=t=>'<p class="hint">'+esc(t)+'</p>'
export const row=(act,label,ic,note='')=>'<button type="button" class="menu" data-act="'+esc(act)+'">'+icon(ic)+'<span>'+esc(label)+'</span><small>'+esc(note)+'</small>'+icon('ChevronRight',16)+'</button>'
export const sheet=globalThis.document?.querySelector('#sheet')
sheet?.addEventListener('close',()=>{if(!sheet.open)sheet.disposeMap?.()})
export function modal(title,content,fn,focus,header){
 sheet.disposeMap?.()
 sheet.setAttribute('aria-label',title)
 sheet.innerHTML='<form><header>'+(header||'<h2>'+esc(title)+'</h2>'+square('close','閉じる','X'))+'</header><div class="body">'+content+'</div></form>'
 sheet.querySelector('form').onsubmit=ev=>{ev.preventDefault();if(fn)fn(Object.fromEntries(new FormData(ev.target)))}
 // Keep passive sheets off buttons and text inputs until the user acts.
 // Titles take initial focus without adding a stop to keyboard navigation.
 const target=sheet.querySelector(focus||'header h2')
 if(target?.matches('header h2'))target.tabIndex=-1
 if(target)target.setAttribute('autofocus','')
 if(!sheet.open)sheet.showModal()
 sheet.scrollTop=0
 if(target)target.focus({preventScroll:true})
}
export function close(){sheet.disposeMap?.();sheet.close();sheet.innerHTML=''}
let timer
export function toast(t,duration=2800){
 const node=$('#toast'); if(sheet.open){let msg=sheet.querySelector('.notice');if(!msg){msg=document.createElement('p');msg.className='notice';sheet.querySelector('header').after(msg)}msg.textContent=t;sheet.scrollTop=0;return}
 ;document.body.append(node)
 node.textContent=t;node.classList.add('visible');clearTimeout(timer)
 timer=setTimeout(()=>node.classList.remove('visible'),duration)
}
export function confirmAction(title,text,label,fn){
 modal(title,info(text)+submit(label),()=>{close();fn()})
}
