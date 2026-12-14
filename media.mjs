import {unit,track} from './study.mjs'
import {audioFile,commit,sizes} from './db.mjs'
import {$,icon as i,btn as b,ib,books,esc as h,select,modal,dialog,notify} from './ui.mjs'

const player=$('#player'),syn=window.speechSynthesis
let files=new Map(), book, chapter='', lesson='', selected, url, speed=1, loop='course', audio, manual
let voices=[],token=0
const updateVoices=()=>{voices=syn?.getVoices()||[]}
updateVoices()
syn?.addEventListener('voiceschanged',updateVoices)
export function stop(){token++;syn?.cancel()}
export async function speak(text,slow){
 stop()
 const request=token
 audio?.pause()
 updateVoices()
 if(syn&&!voices.length)await new Promise(resolve=>setTimeout(resolve,550))
 if(token!==request)return
 updateVoices()
 const ko=voices.filter(v=>/^ko([-_]|$)/i.test(v.lang))
 const voice=ko.find(v=>v.localService&&/^ko-KR$/i.test(v.lang))||ko.find(v=>v.localService)||ko[0]
 if(!voice)return notify('没有可用的韩语语音，请安装或启用系统韩语语音')
 const utter=new SpeechSynthesisUtterance(text)
 utter.voice=voice;utter.lang=voice.lang;utter.rate=slow ? 0.72 : 1
 utter.onerror=()=>{if(token===request)notify('发音失败，请检查韩语语音及网络')}
 syn.speak(utter)
}
export const bytes=n=>n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB'
export const syncFiles=async()=>{files=new Map((await sizes()).map(s=>[s.key,s]))}
const number=t=>String(t.audio_track).padStart(3,'0')
const available=pack=>pack.tracks.filter(t=>t.book_id===book&&t.audio_path)
function closePlayer(){
 audio?.pause()
 if(url)URL.revokeObjectURL(url)
 player.hidden=true;player.innerHTML=''
 document.body.classList.remove('playing')
 url=selected=audio=null
}
export function resetAudio(){closePlayer();files.clear();book=undefined;chapter=lesson=''}
export function audioView(pack,current){
 book??=current
 const a=pack.tracks.filter(t=>t.book_id===book)
 const loaded=a.filter(t=>files.has(track(t)))
 const total=loaded.reduce((n,t)=>n+files.get(track(t)).size,0)
 const rows=a.filter(t=>(!chapter||t.chapter===+chapter)&&(lesson===''||t.lesson===+lesson))
 return `<div class="heading row"><h1>教材原声</h1>${b('go','返回学习','paper','home')}</div>
 <div class="grid library"><div class="panel stack">
 ${select('ab',books,book,'录音册数')}
 ${select('ac',[['','全部章节'],...pack.chapters.filter(c=>c.book_id===book).map(c=>[c.chapter,c.chapter+'. '+c.chapter_title])],chapter,'录音章节')}
 ${chapter?select('al',[['','全部课次'],...pack.contents.filter(l=>l.book_id===book&&l.chapter===+chapter).map(l=>[l.lesson,(l.lesson||'章末')+' · '+l.lesson_title])],lesson,'录音课次'):''}
 <b>已导入 ${loaded.length} / ${a.length} 轨 · ${bytes(total)}</b>
 <small>全部录音占用 ${bytes([...files.values()].reduce((n,s)=>n+s.size,0))}。每次请选择当前册 MP3，文件保存在本机。</small>
 ${b('mp3',i('upload')+'多选 MP3','primary')}
 ${'webkitdirectory' in $('#folder')?b('folder','选择本册文件夹','soft'):''}
 ${loaded.length?b('removeBook','删除本册已导入音频','danger'):''}
 ${book===2?'<p>第二册 001–006 原文件缺失，已禁用播放。</p>':''}
 <small>整轨按教材页标关联。词卡发音另用韩语语音合成。</small></div>
 <section class="panel"><h2>第 ${book} 册 · ${rows.length} 轨</h2>
 ${rows.map(t=>`<div class="word"><div><b>${number(t)}　${h(t.audio_type)}</b><small>第 ${t.chapter} 章 · ${t.lesson?'第 '+t.lesson+' 课':'章末'} · p.${t.textbook_page} · ${h(t.verification)}</small></div>
 ${!t.audio_path?'<small>缺失</small>':files.has(track(t))?ib('play','play','播放 '+number(t),track(t),'accent'):b('manual','未导入 · 指定','paper',track(t))}</div>`).join('')||'<p>此课没有音轨标记。</p>'}</section></div>`
}
export async function importFiles(list,pack,render,confirm2){
 const rows=available(pack), candidates=new Map(), unknown=[]
 const all=list.filter(f=>/\.mp3$/i.test(f.name)&&f.size>0)
 if(!all.length)return notify('没有可用的 MP3')
 for(const file of all){
  let match=rows.find(t=>t.audio_path.split('/').at(-1)===file.name)
  // A damaged prefix can be ignored only with both an explicit volume and a unique track.
  if(!match){
   const numbers=file.name.match(/(?:^|[^\d])([1-6])[_ -](\d{3})(?=[_. -])/)
   if(numbers && +numbers[1]===book)
     match=rows.find(t=>t.audio_track===+numbers[2] && t.audio_path.split('/').at(-1).includes(numbers[2]))
  }
  if(!match||candidates.has(track(match))) unknown.push(file)
  else candidates.set(track(match),file)
 }
 const items=[...candidates]
 if(items.length){
  const overlap=items.filter(([k])=>files.has(k)).length
  const msg=`将按第 ${book} 册索引导入 ${items.length} 轨，覆盖 ${overlap} 轨。确认文件来自该册？`
  if(!(overlap?confirm2(msg):confirm(msg)))return
  await commit({audio:items})
  if(selected&&candidates.has(track(selected)))closePlayer()
  await syncFiles();render()
 }
 if(unknown.length){
  manual=unknown
  modal('指定未匹配的录音',`<p>请按原文件核对第 ${book} 册音轨。已匹配 ${items.length} 轨。</p>
  <div class="stack">${unknown.map((file,j)=>`<label>${h(file.name)}${select('manual'+j,[['','跳过'],...rows.map(t=>[track(t),number(t)+' '+t.audio_type])],'','指定音轨')}</label>`).join('')}
  ${b('assign','确认映射','primary')}</div>`)
 }else notify('已导入 '+items.length+' 轨')
}
async function play(key,pack){
 const t=pack.tracks.find(t=>track(t)===key)
 if(!t?.audio_path||!files.has(key))return notify('音频缺失或未导入')
 const file=await audioFile(key)
 if(!file)return notify('文件不可用，请刷新')
 stop();closePlayer()
 selected=t
 url=URL.createObjectURL(file)
 player.innerHTML=`<div class="row"><b>第 ${t.book_id} 册 · ${number(t)} ${h(t.audio_type)}</b>${ib('stopPlayer','close','关闭播放器')}</div>
 <audio controls controlslist="nodownload" preload="metadata"></audio>
 <div class="row">${ib('previousTrack','back','上一轨')}${select('speed',[.75,1,1.25,1.5].map(s=>[s,s+'×']),speed,'播放速度')}
 ${select('loop',[['course','本课连播'],['one','单曲循环'],['stop','单曲停止']],loop,'播放方式')}${ib('nextTrack','next','下一轨')}</div>`
 player.hidden=false;document.body.classList.add('playing')
 audio=$('#player audio');audio.src=url;audio.playbackRate=speed;audio.loop=loop==='one'
 audio.onplay=stop
 audio.onended=()=>{if(loop==='course')step(pack,1,true)}
 try{await audio.play()}catch{notify('无法自动播放，请用播放键重试或检查文件')}
}
function step(pack,delta,course){
 const a=pack.tracks.filter(t=>t.book_id===selected.book_id&&files.has(track(t))&&(!course||unit(t)===unit(selected)))
 const next=a[a.indexOf(selected)+delta]
 if(next)return play(track(next),pack)
 notify(course?'本课已导入音轨播放完毕':'没有更多已导入音轨')
}
export async function mediaAction(a,k,pack,render,confirm2){
 switch(a){
 case 'stopPlayer':return closePlayer()
 case 'play':return play(k,pack)
 case 'nextTrack':case 'previousTrack':return step(pack,a==='nextTrack'?1:-1,false)
 case 'manual':{
   const input=document.createElement('input');input.type='file';input.accept='.mp3'
   input.onchange=async()=>{
    const file=input.files[0]
    if(!file?.size||!/\.mp3$/i.test(file.name))return notify('请选择 MP3')
    if(!confirm2('指定 '+file.name+' 为第 '+k.split('-')[0]+' 册第 '+k.split('-')[1]+' 轨？'))return
    try{await commit({audio:[[k,file]]});await syncFiles();render()}catch(e){notify('未保存，请检查空间或刷新页面 '+e.message)}
   }
   input.click();return
 }
 case 'assign':{
   const pairs=manual.map((file,j)=>[$('[data-field="manual'+j+'"]').value,file]).filter(([key])=>key)
   if(!pairs.length)return dialog.close()
   if(new Set(pairs.map(x=>x[0])).size!==pairs.length)return notify('同一轨只能指定一个文件')
   if(!confirm2('保存 '+pairs.length+' 条指定映射？相同音轨将替换。'))return
   await commit({audio:pairs});manual=null;dialog.close();break
 }
 case 'removeBook':
   if(!confirm2('从浏览器删除第 '+book+' 册录音？原文件不变。'))return
   await commit({audio:available(pack).map(t=>[track(t),null])});break
 default:return
 }
 if(selected?.book_id===book)closePlayer()
 await syncFiles();render()
}
export function changeMedia(k,v,render){
 if(k==='ab'){book=+v;chapter=lesson=''}
 else if(k==='ac'){chapter=v;lesson=''}
 else if(k==='al')lesson=v
 else if(k==='speed'){speed=+v;audio.playbackRate=speed;return true}
 else if(k==='loop'){loop=v;audio.loop=v==='one';return true}
 else return k.startsWith('manual')
 render();return true
}
