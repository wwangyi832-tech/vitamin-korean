const paths={
 home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 cards:'M5 16 2 6l12-4 1 3M8 8h13v13H8zM12 12h5m-5 4h3',
 chart:'M3 20V10h4v10zM10 20V4h4v16zM17 20v-7h4v7z',
 gear:'M10 2h4l1 3 2 1 3-.5 2 3.5-2 2v2l2 2-2 3.5-3-.5-2 1-1 3h-4l-1-3-2-1-3 .5L2 15l2-2v-2L2 9l2-3.5L7 6l2-1zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
 audio:'M3 17v-5a9 9 0 0 1 18 0v5M3 14q0-2 2-2h2v8H5q-2 0-2-2zM21 14q0-2-2-2h-2v8h2q2 0 2-2z',
 moon:'M21 14A9 9 0 0 1 10 3q-8 1-8 10a10 10 0 0 0 19 1Z',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 star:'M12 2l3.1 6.3 7 .9-5.1 5 1.2 7L12 18l-6.2 3.2 1.2-7-5.1-5 7-.9Z',
 next:'m9 5 7 7-7 7',back:'m15 5-7 7 7 7',arrow:'M4 12h16m-7-7 7 7-7 7',
 upload:'M12 16V3m-6 6 6-6 6 6M3 15v5h18v-5',close:'m6 6 12 12M6 18 18 6',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2',
 sound:'M3 9h4l5-5v16l-5-5H3zM16 9q3 3 0 6m3-9q6 6 0 12',
 replay:'M4 10a8.4 8.4 0 1 1 1 7M4 4v6h6',
 switch:'M3 8h17l-5-5M21 16H4l5 5',check:'M4 12l5 5L20 6',
 plus:'M12 4v16M4 12h16',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
 phone:'M6 2h12v20H6zM11 18h2',edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
 play:'M6 4v16l14-8z',info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.1',
 flag:'M5 22V4q4-2 7 0t8 0v10q-4 2-8 0t-7 0',
 calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 11h18M8 16h1m5 0h1',
 cloud:'M8 18H6a4 4 0 0 1 0-8 6 6 0 0 1 12 0 4 4 0 0 1 0 8h-2m-4 3V11m-4 4 4-4 4 4'
}
export const icon=n=>`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[n]}"/></svg>`
export const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const $=s=>document.querySelector(s)
export function btn(act,label,cls='',key='',title=''){
  return `<button type="button" data-act="${act}" data-key="${esc(key)}" class="${cls}" ${title?'aria-label="'+esc(title)+'" title="'+esc(title)+'"':''}>${label}</button>`
}
export const ib=(a,n,title,k='',cls='')=>btn(a,icon(n),'round '+cls,k,title)
export const bar=(n,total)=>`<progress max="${total||1}" value="${Math.min(n,total)}"></progress>`
export const select=(name,arr,value,title)=>`<select aria-label="${title}" data-field="${name}">${arr.map(i=>{
 const [k,text]=Array.isArray(i)?i:[i,i]
 return `<option value="${esc(k)}" ${String(value)===String(k)?'selected':''}>${esc(text)}</option>`
}).join('')}</select>`
export const books=Array.from({length:6},(_,i)=>[i+1,'第 '+(i+1)+' 册'])
export const modes=[['card','卡片自评'],['zh','韩选中'],['ko','中选韩'],['spell','韩语拼写']]
export const tags=['核心词汇','补充词汇','常用表达','短语','惯用语','章末附项']
export const dialog=$('dialog')
export function modal(title,body){
  if($("#notice")) document.body.append($("#notice"))
  dialog.innerHTML=`<div class="row"><h2>${esc(title)}</h2>${ib('close','close','关闭')}</div>`+body
  if(!dialog.open) dialog.showModal()
  dialog.scrollTop=0
}
let timeout
export function notify(msg){
  const el=$('#notice')
  ;(dialog.open?dialog:document.body).append(el)
  el.textContent=msg
  el.hidden=false
  clearTimeout(timeout)
  timeout=setTimeout(()=>{el.hidden=true},4000)
}
dialog.addEventListener('close',()=>{if($('#notice'))document.body.append($('#notice'))})
export function help(){
 return `<details><summary>在哪里找到数据包？</summary><p>在项目文件夹中打开 processed → private，选择 vitamin_korean_data.json。手机上请先通过自己的设备安全传输该文件。</p></details>
 <details><summary>如何离线学习？</summary><p>首次联网打开、导入数据后，在设置中检查离线状态。iPhone 请用 Safari 分享 → 添加到主屏幕，Android 请在浏览器菜单选择安装应用。建议先安装，再在主屏幕应用内导入。更换浏览器或清除站点数据会影响记录，请定期备份。</p></details>
 <details><summary>教材录音需要单独导入吗？</summary><p>是的。词库导入后，从耳机图标进入教材原声，按册选择 MP3。单词朗读使用设备韩语语音，离线能力因设备而异。</p></details>`
}

