import {defaults,empty,gid,oid,unit,day,summarize,advance,normalize,spellings,unique,shuffle,choices} from './study.mjs'
import {openDB,commit,validate,restore,backup,sizes} from './db.mjs'
import {$,esc as h,icon as i,btn as b,ib,select as sel,books,modes,tags,bar,modal,dialog,notify,help} from './ui.mjs'
import {audioView,mediaAction,speak,stop,importFiles,bytes,resetAudio,syncFiles,changeMedia} from './media.mjs'

const tabs={home:'学习',book:'词库',cards:'背词',chart:'统计',gear:'设置'}
const main=$('main')
const logKey='vitamin-prefs:'+new URL('.',location.href).pathname
let pack,u,p,st,words,byId,due,fresh,review,streak,mastered,tab='home',busy=false,span=7
let f={}, revealed=false, answers=[], result='',storage='',offline=false,waiting
// Device preference stays outside user backups and the study database.
const sizeKey=logKey+'-size'
const sizesUI=[['auto','跟随设备自动适配'],['standard','标准'],['comfort','舒适 · 115%'],['large','大号 · 125%'],['xl','超大 · 150%']]
const root=document.documentElement
try{root.dataset.size=localStorage.getItem(sizeKey)||'auto'}catch{root.dataset.size='auto'}
const blankFilters=()=>({book:p.book,chapter:'',lesson:'',type:'',pos:'',state:'',q:'',limit:50})
const title=(w)=>`第 ${w.book_id} 册 · 第 ${w.chapter} 章 · ${w.lesson?'第 '+w.lesson+' 课':'章末选学'}`
const eligible=w=>(p.optional||!w.optional)&&(p.kind==='all'||p.kind===w.word_type)
const pending=()=>u.session?.queue.length+(u.session?.feedback?1:0)
const progress=arr=>arr.filter(w=>st.done.has(oid(w))).length
const metric=(n,label)=>`<div class="metric"><strong>${n}</strong><small>${label}</small></div>`
const emptyText=text=>`<p class="empty">${text}</p>`
const jump=(a,label,n,key='')=>b(a,i(n)+label+i('next'),'jump',key)
const confirm2=text=>confirm(text)&&confirm('请再次确认。此操作会更改本机数据，无法自动恢复。')
const current=()=>byId.get(u.session?.feedback?.key||u.session?.queue[0])
const lookup=k=>byId.get(k)
const status=w=>st.states.get(gid(w))?.status||'未学习'
const voice=w=>ib('speak','sound','朗读韩语',oid(w),'accent')
const star=w=>ib('star','star',u.stars[oid(w)]?'取消收藏':'收藏',oid(w),u.stars[oid(w)]?'filled':'')
const today=()=>st.daily.get(day())
function refresh(){
  p=u.prefs
  document.documentElement.dataset.theme=p.theme
  st=summarize(u.events)
  fresh=today()?.fresh.size||0
  review=today()?.review.size||0
  streak=0
  for(let offset=today()?0:-1;st.daily.has(day(Date.now(),offset));offset--) streak++
  mastered=[...st.states.values()].filter(s=>s.status==='已掌握').length
  words=(pack?.words||[]).map(w=>u.edits[oid(w)]?{...w,...u.edits[oid(w)]}:w)
  byId=new Map(words.map(w=>[oid(w),w]))
  // Keep a review attached to the most recently studied occurrence, even across books.
  const latest=new Map()
  for(const event of u.events)latest.set(event.group,event.occ)
  due=[...latest].filter(([group])=>st.states.get(group).due<=Date.now())
    .sort(([a],[b])=>st.states.get(a).due-st.states.get(b).due).map(([,key])=>byId.get(key))
}
async function save(v,more={}){
  await commit({profile:v,...more})
  if(more.reset) pack=null
  if(more.pack) pack=more.pack
  u=v
  refresh()
  try{localStorage.setItem(logKey,JSON.stringify(p))}catch{notify('偏好已保存至本地数据库')}
}
async function preference(key,value){
  await save({...u,prefs:{...p,[key]:value}})
  if(key==='book'){f=blankFilters();changeMedia('ab',value,()=>{})}
  render()
}
function go(name){
  if(!pack&&name!=='gear'&&name!=='home'){notify('请先导入私有教材，再进入'+tabs[name]);name='home'}
  stop()
  dialog.close()
  tab=name
  if(name==='book') f=blankFilters()
  revealed=false;result=''
  render()
  window.scrollTo(0,0)
  main.focus({preventScroll:true})
}
function render(){
  const dark=p.theme==='dark'||p.theme==='system'&&matchMedia('(prefers-color-scheme:dark)').matches
  $('header').innerHTML=`<div class="row wrap"><div class="brand"><img alt="" src="./icon-192.png">Vitamin Korean</div>
  <div class="tools">${pack?ib('audio','audio','教材原声'):''}${ib('theme',dark?'sun':'moon',dark?'切换浅色':'切换深色')}</div></div>`
  $('nav').innerHTML=`<div>${Object.entries(tabs).map(([n,t])=>b('go',i(n)+t,n===tab||tab==='study'&&n==='cards'||tab==='audio'&&n==='home'?'active':'',n)).join('')}</div>`
  const pages={home,book:library,cards:practice,study,chart:stats,gear:settings,audio:()=>audioView(pack,p.book)}
  main.innerHTML=!pack && tab!=='gear'?welcome():pages[tab]()
  if(tab==='gear') storageInfo()
  if(tab==='study'&&$('#answer')) $('#answer').focus({preventScroll:true})
}
function welcome(){
 return `<section class="welcome panel"><div class="art"><img src="./orange.svg" alt="捧着课本的橘子"><h1>안녕하세요!</h1><p>每天一点，学会用韩语表达。</p></div>
 <div class="intro"><span class="badge mint">${i('lock')} 仅保存在此设备</span>
 <h1>导入你的韩语词库</h1><p>选择私有数据包，一次导入六册教材。<br>学习进度会自动保存在当前浏览器。</p>
 <div class="drop"><span class="token">${i('cloud')}</span><b>vitamin_korean_data.json</b><small>支持拖放 JSON 文件到这里</small>
 ${b('pack',i('upload')+'选择数据包','primary')}</div></div></section>
 <section class="faq"><h2>使用帮助</h2>${help()}</section>`
}
function resume(){
 return pending()?b('resume',i('play')+'继续上次学习 · 剩 '+pending()+' 张','mint wide'):''
}
function home(){
 const a=words.filter(w=>w.book_id===p.book), n=progress(a)
 const recent=unique(u.events.slice().reverse().map(e=>lookup(e.occ)),unit).slice(0,3)
 return `<div class="row heading"><h1>今日学习</h1><span class="muted">${new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})}</span></div>
 <div class="grid"><div class="stack">
 <section class="panel hero"><img src="./orange.svg" alt=""><div class="badge">当前教材</div><h2>维他命韩国语 ${p.book}</h2>
 ${b('switch',i('switch')+'切换教材','paper')}<div class="row"><b>教材进度</b><small>${n} / ${a.length} 格</small></div>${bar(n,a.length)}</section>
 <section class="panel stack"><div class="row"><h2>今日任务</h2>${b('go','目标设置 '+i('gear'),'link','gear')}</div>
 <div class="two"><div>${metric(fresh+' / '+p.goal,'今日新学 · 组') }${bar(fresh,p.goal)}</div>
 <div>${metric(due.length,'全库待复习 · 已复习 '+review+' 组') }${bar(review,review+due.length)}</div></div>
 <div class="two">${b('new',fresh>=p.goal?'加学新词':'开始学习','primary')}${b('review','开始复习','soft')}</div>${resume()}
 <small>新词 · ${p.scope==='all'?'全部教材':'第 '+p.book+' 册'} · ${p.kind==='all'?'核心与补充':p.kind}${p.optional?' · 含章末':''}</small>
 </section></div><div class="stack">
 <section class="panel"><div class="row"><h2>学习概览</h2>${b('go','详情 '+i('next'),'link','chart')}</div>
 <div class="metrics">${metric(st.states.size,'累计学习组')+metric(mastered,'已掌握组')+metric(streak,'连续天数')}</div></section>
 <section class="panel shortcuts">${jump('audio','教材原声','audio')+jump('special','收藏夹 · '+Object.keys(u.stars).length,'star','收藏')+jump('special','生词本 · '+Object.keys(u.hard).length,'flag','生词')+jump('special','错词本 · '+st.errors.size,'replay','错词')}</section>
 <section class="panel"><h2>最近学习</h2>${recent.map(w=>jump('unit',title(w)+' '+h(w.chapter_title),'book',oid(w))).join('')||emptyText('完成第一张卡片后，这里会显示最近章节。')}</section></div></div>`
}
function filtered(){
 const q=f.q.trim().normalize('NFC').toLowerCase()
 return words.filter(w=>(!f.book||w.book_id===+f.book)&&(!f.chapter||w.chapter===+f.chapter)
 &&(f.lesson===''||w.lesson===+f.lesson)&&(!f.type||w.word_type===f.type||w.part_of_speech===f.type||f.type==='章末附项'&&w.optional)
 &&(!f.pos||w.part_of_speech===f.pos)
 &&(!q||[w.korean,w.chinese,w.english].some(v=>v?.normalize('NFC').toLowerCase().includes(q)))
 &&(!f.state||({'已学习':st.states.has(gid(w)),'未学习':!st.states.has(gid(w)),'已掌握':status(w)==='已掌握',
 '收藏':u.stars[oid(w)],'生词':u.hard[oid(w)],'错词':st.errors.has(oid(w))})[f.state]))
}
function directory(book){
 return pack.chapters.filter(c=>c.book_id===+book).map(c=>{
  const rows=words.filter(w=>w.book_id===+book&&w.chapter===c.chapter)
  return `<details ${+f.chapter===c.chapter&&+f.book===+book?'open':''}><summary>${c.chapter}. ${h(c.chapter_title)}　<small>${progress(rows)}/${c.total}</small></summary>
  ${b('range','查看整章','soft wide',[book,c.chapter].join('-'))}
  ${pack.contents.filter(l=>l.book_id===+book&&l.chapter===c.chapter).map(l=>b('range',`<span>${l.lesson?'第 '+l.lesson+' 课':'选学'} · ${h(l.lesson_title)}</span><small>${progress(rows.filter(w=>w.lesson===l.lesson))}/${l.total}</small>`,'lesson',unit(l))).join('')}</details>`
 }).join('')
}
function library(){
 return `<div class="row heading"><h1>教材词库</h1>${b('switch','当前第 '+p.book+' 册 '+i('switch'),'paper')}</div>
 <div class="grid library"><aside class="panel"><div class="row"><h2>教材目录</h2>${sel('f.book',[['','全部六册'],...books],f.book,'浏览教材')}</div>
 ${f.book?directory(f.book):books.map(([k,n])=>jump('range','维他命韩国语 · '+n,'book',k)).join('')}</aside>
 <section class="panel stack"><label class="search">${i('search')}<input type="search" id="query" aria-label="搜索" value="${h(f.q)}" placeholder="搜索韩语、中文或英文"></label>
 <div class="tools filters">${sel('f.type',[['','全部类别'],...tags],f.type,'词汇类别')}
 ${sel('f.pos',[['','全部词性'],...new Set(words.map(w=>w.part_of_speech))],f.pos,'词性')}
 ${sel('f.state',[['','全部状态'],'已学习','未学习','已掌握','收藏','生词','错词'],f.state,'学习状态')}
 ${b('clearFilters','重置筛选','link')}</div><div id="list">${wordList()}</div></section></div>`
}
function wordList(){
 const a=filtered()
 const label=[f.book?'第 '+f.book+' 册':'全库',f.chapter?'第 '+f.chapter+' 章':'',f.lesson===''?'':+f.lesson?'第 '+f.lesson+' 课':'章末'].filter(Boolean).join(' · ')
 return `<div class="row"><small>${label} · ${a.length} 格</small>${b('rangeStudy','学习所选 '+i('play'),'primary')}</div>
 ${a.slice(0,f.limit).map(w=>`<div class="word">${voice(w)}${b('detail',`<span><strong lang="ko">${h(w.korean)}</strong><small>${h(w.part_of_speech)} · ${h(w.chinese)}</small></span><small>${status(w)}<br>${w.optional?'章末':w.word_type}</small>`,'wordlink',oid(w))}${star(w)}</div>`).join('')||emptyText('没有符合条件的记录')}
 ${a.length>f.limit?b('more','显示更多','soft wide'):''}`
}
function detail(key){
 const w=lookup(key), state=st.states.get(gid(w))
 modal('词汇详情',`<div class="stack"><div class="row"><h1 lang="ko">${h(w.korean)}</h1><div class="tools">${voice(w)}${star(w)}</div></div>
 <div><span class="badge">${h(w.part_of_speech)}</span> <b>${h(w.chinese)}</b>${w.english?'<p>'+h(w.english)+'</p>':''}
 ${w.notes?'<p>'+h(w.notes)+'</p>':''}${w.example_ko?'<p>'+h(w.example_ko)+' '+h(w.example_zh)+'</p>':''}</div>
 <div class="tools">${b('hard',u.hard[key]?'移出生词本':'加入生词本','mint',key)}${b('edit',i('edit')+'个人纠错','soft',key)}${b('slow','慢速朗读','paper',key)}</div>
 <div class="inset">${status(w)}${state?' · 已答 '+state.reps+' 次 · 遗忘 '+state.lapses+' 次<br>下次复习 '+new Date(state.due).toLocaleString():''}</div>
 <div><b>${title(w)}</b><p>${h(w.chapter_title)} / ${h(w.lesson_title)}<br>教材第 ${w.textbook_page} 页 · PDF ${w.pdf_page} · ${h(w.source)}</p>
 <small>${h(w.review_status)} · ${h(w.group_status)}<br>${u.edits[key]?'个人修改':h(w.chinese_origin)} · ${h(w.word_type)}</small></div>
 <details><summary>相关教材位置</summary>${words.filter(v=>gid(v)===gid(w)||v.korean===w.korean).map(v=>b('detail',title(v)+' · p.'+v.textbook_page+' '+(gid(v)===gid(w)?'同组':'独立组')+' '+h(v.chinese),'lesson',oid(v))).join('')}</details></div>`)
}
function edit(key){
 const w=lookup(key)
 modal('个人纠错',`<form id="edit" class="stack" data-key="${key}"><h2>${h(w.korean)}</h2>${[['chinese','中文释义'],['part_of_speech','词性'],['notes','备注']].map(([k,t])=>`<label>${t}<textarea name="${k}" maxlength="800" ${k==='notes'?'':'required'}>${h(w[k])}</textarea></label>`).join('')}<button class="primary">保存个人版本</button>${u.edits[key]?b('original','恢复教材版本','paper',key):''}</form>`)
}

function options(){
 return `<div class="stack">
 <label>练习模式 ${sel('mode',modes,p.mode,'练习模式')}</label>
 <label>卡片正面 ${sel('reverse',[['false','韩语'],['true','中文']],p.reverse,'卡片正面')}</label>
 ${[['random','随机顺序'],['auto','自动朗读韩语'],['slow','慢速发音']].map(([k,t])=>toggle(k,t)).join('')}</div>`
}
function toggle(k,t){
 return `<label>${t}<input type="checkbox" data-field="${k}" ${p[k]?'checked':''}></label>`
}
function practice(){
 return `<h1 class="heading">背词练习</h1><div class="grid"><section class="panel stack"><h2>开始一轮</h2>${resume()}
 <small>${p.scope==='all'?'六册':'第 '+p.book+' 册'} · 每轮最多 ${p.goal} 组 · ${h(modes.find(([k])=>k===p.mode)[1])}</small>
 <div class="two">${b('new','学习新词','primary')+b('review','到期复习 '+due.length,'soft')}</div>
 ${jump('allPractice','按计划范围练习','cards')+jump('drill','错词专项','replay','错词')+jump('drill','收藏专项','star','收藏')+jump('drill','生词专项','flag','生词')+jump('go','指定章节或筛选词汇','book','book')}
 </section><section class="panel stack"><h2>练习设置</h2>${options()}</section></div>`
}
function unfinished(a){
 const unseen=a.filter(w=>!st.done.has(oid(w)))
 return unseen.length?unseen:a
}
function plan(){
 return words.filter(w=>(p.scope==='all'||w.book_id===p.book)&&eligible(w))
}
async function start(a,label,limit=p.goal,prioritize=false){
 if(p.mode==='spell') a=a.filter(w=>spellings(w.korean).length)
 if(!a.length) return notify(p.mode==='spell'?'没有可拼写的词，请尝试卡片模式':'当前范围没有可学习的词汇')
 if(prioritize)a=unfinished(a)
 if(p.random)a=shuffle(a)
 const queue=unique(a).slice(0,limit).map(oid)
 if(pending()&&!confirm2('当前学习尚未结束。替换未完成的队列？已作答记录将保留。')) return
 await save({...u,session:{queue,mode:p.mode,reverse:p.reverse,label,total:queue.length,answered:[],correct:0}})
 nextCard()
}
function nextCard(){
 tab='study';revealed=!!u.session.feedback;result=u.session.feedback?.message||'';answers=[]
 render()
 window.scrollTo(0,0)
 if(pending()&&!revealed&&p.auto&&frontKo(u.session)) speak(current().korean,p.slow)
}
const frontKo=s=>s.mode==='zh'||(s.mode==='card'&&!s.reverse)
function study(){
 const s=u.session, n=s.answered.length, prev=s.answered.at(s.feedback?-2:-1)
 const actions=`<div class="tools center">${prev?b('detail',i('back')+'上一词','link',prev):''}${s.undo?b('undo',i('replay')+'撤销','link'):''}${b('go',pending()?'暂停':'返回背词','link','cards')}</div>`
 if(!pending()) return `<section class="panel roundEnd stack"><img src="./orange.svg" alt=""><h1>本轮完成！</h1><p>${h(s.label)} · ${s.total} 个学习组</p><div class="metrics">${metric(n,'作答次数')+metric(n-s.correct,'需巩固')+metric(Math.round(100*s.correct/n)+'%','正确率')}</div>${b('go','查看学习统计','primary','chart')}${actions}</section>`
 const w=current(),ko=frontKo(s),key=oid(w)
 if(!s.feedback&&!answers.length&&['zh','ko'].includes(s.mode)) answers=choices(w,words,ko?'chinese':'korean')
 const card=s.mode==='card'||answers.length===1
 const back=`<div class="meaning"><h2>${h(ko?w.chinese:w.korean)}</h2><p><span class="badge">${h(w.part_of_speech)}</span> ${h(w.english)}</p>${w.notes?'<small>'+h(w.notes)+'</small>':''}</div>`
 return `<div class="study stack"><div class="row"><b>${h(s.label)} · ${modes.find(([k])=>k===s.mode)[1]}</b><small>已答 ${n} · 剩余 ${s.queue.length}</small></div>${bar(n,n+s.queue.length)}
 <section class="panel stack">
 <div class="row"><small>${title(w)} · p.${w.textbook_page}</small><div class="tools">${ib('hard','flag',u.hard[key]?'移出生词本':'加入生词本',key,u.hard[key]?'filled':'')}${star(w)}</div></div>
 <div class="face" ${card&&!revealed?'data-act="flip"':''}>
 <h1>${h(ko?w.korean:w.chinese)}</h1>
 ${ko||revealed?voice(w):''}
 ${revealed?back:''}</div>
 ${card?revealed?`<div class="grades">${['不认识','模糊','认识','熟练'].map((t,k)=>b('grade',t,'grade',k)).join('')}</div>`:b('flip','查看释义','primary wide'):
 revealed?`<div class="inset">${h(result)}</div>${b('next','下一张 '+i('arrow'),'primary')}`:
 s.mode==='spell'?`<form id="spell" class="stack"><input id="answer" type="text" lang="ko" autocomplete="off" placeholder="输入韩语拼写" required><button class="primary">检查答案</button></form>`:
 `<div class="two">${answers.map((v,j)=>b('choice',h(v),'paper',j)).join('')}</div>`}
 </section>${actions}</div>`
}
async function grade(g,message=''){
 const s=u.session, w=current()
 if(!w||s.feedback||(!message&&!revealed)) return
 const time=Date.now(),id=crypto.randomUUID()
 const e={id,group:gid(w),occ:oid(w),grade:g,time,day:day(time)}
 const session=advance(s,g)
 session.undo={...s,undo:null,event:id}
 if(message)session.feedback={key:oid(w),message}
 await save({...u,session,events:[...u.events,e]})
 nextCard()
 if(message&&!frontKo(s)&&p.auto)speak(w.korean,p.slow)
}
function reveal(correct){
 if(revealed)return
 if(correct!==undefined)return grade(correct?2:0,correct?'回答正确':'还需巩固，本轮首次答错会再出现一次')
 revealed=true
 render()
 if(!frontKo(u.session)&&p.auto)speak(current().korean,p.slow)
}
function stats(){
 const rows=Array.from({length:span},(_,j)=>{
   const d=day(Date.now(),j-span+1), v=st.daily.get(d)
   return {d,n:v?.fresh.size||0,r:v?.review.size||0}
 })
 const max=Math.max(1,...rows.map(v=>v.n+v.r))
 const events=[...st.daily.entries()].sort(([a],[b])=>b.localeCompare(a))
 return `<div class="row heading"><h1>学习统计</h1><small>独立组 ${st.states.size} / ${pack.counts.distinct}</small></div>
 <div class="grid"><div class="stack"><section class="panel">
 <div class="metrics">${metric(fresh,'今日新学')+metric(review,'今日复习')+metric(due.length,'当前到期')}</div>
 <div class="metrics">${metric(mastered,'已掌握组')+metric(streak,'连续天数')+metric(st.errors.size,'错词格')}</div>
 <p>总作答 ${u.events.length} 次 · 正确率 ${u.events.length?Math.round(st.correct/u.events.length*100)+'%':'—'}</p><small>认识、熟练及答题正确计为正确。新学和到期复习按日去重。</small></section>
 <section class="panel stack"><div class="row"><h2>学习趋势</h2>${sel('span',[[7,'近 7 天'],[30,'近 30 天']],span,'趋势周期')}</div>
 <div class="chart">${rows.map(({d,n,r})=>`<button data-act="date" data-key="${d}" aria-label="${d} 新学${n} 复习${r}"><span style="height:${r/max*100}%"></span><span style="height:${n/max*100}%"></span></button>`).join('')}</div>
 <div class="row"><small>${rows[0].d.slice(5)}</small><small><em>● 新学</em>　● 复习</small><small>今天</small></div>
 <h2>学习日历</h2><small>近 12 周 · 颜色越深表示作答越多</small>
 <div class="heat">${Array.from({length:84},(_,j)=>{
  const d=day(Date.now(),j-83), n=st.daily.get(d)?.attempts||0
  return b('date','','heat'+(n?Math.min(4,Math.ceil(n/8)):0),d,d+' 作答 '+n)
 }).join('')}</div>
 <details><summary>每日记录</summary>${events.map(([d,v])=>b('date',d+'　新学 '+v.fresh.size+' · 复习 '+v.review.size,'lesson',d)).join('')||emptyText('暂无学习记录')}</details>
 </section></div><section class="panel"><h2>教材进度</h2><p>按实际答过的位置统计 · ${st.done.size} / ${words.length} 格</p>
 ${books.map(([k,name])=>{const a=words.filter(w=>w.book_id===k);return `<details><summary>${name}　${progress(a)} / ${a.length}</summary>${directory(k)}</details>${bar(progress(a),a.length)}`}).join('')}</section></div>`
}
function settings(){
 return `<h1 class="heading">设置</h1><div class="grid"><div class="stack">
 <section class="panel stack"><h2>每日计划</h2>
 <label>每日新词目标<input aria-label="每日新词目标" type="number" min="1" max="500" value="${p.goal}" data-field="goal"></label>
 <label>学习范围 ${sel('scope',[['book','当前册'],['all','全部六册']],p.scope,'学习范围')}</label>
 <label>词汇范围 ${sel('kind',[['all','核心与补充'],...tags.slice(0,2)],p.kind,'词汇范围')}</label>
 ${toggle('optional','包括章末附项')}<small>复习覆盖全库已学到期组。手动选择词汇可独立于每日计划练习。</small></section>
 <section class="panel stack"><h2>学习偏好</h2>${options()}
 ${b('diagnose','查看布局诊断','paper')}
 <label>界面大小 ${sel('uiSize',sizesUI,root.dataset.size,'界面大小')}</label>
 <label>主题 ${sel('theme',[['system','跟随系统'],['light','浅色'],['dark','深色']],p.theme,'主题')}</label>
 <small>发音使用设备韩语语音，部分设备需联网。缺少时请安装系统韩语语音。</small>
 <details><summary>如何复习和计算进度？</summary><p>不认识会在本轮再练一次，10 分钟后到期。模糊隔天再练。初次认识或熟练分别在 1 天或 4 天后复习，之后按表现延长，间隔达到 21 天计为已掌握。</p><p>同义词共享记忆。每课进度只计算本课实际答过的词格。今日新学和到期复习按学习组分别去重。错词本保留所有答错过的位置。</p></details></section></div>
 <div class="stack"><section class="panel"><h2>本机数据</h2><p>${pack?'教材 v'+pack.data_version+' · '+words.length+' 格 · '+pack.counts.distinct+' 组':'尚未导入教材'}</p>
 ${jump('pack',pack?'更新教材数据':'导入教材数据','upload')}
 ${pack?jump('audio','管理教材原声','audio')+jump('backup','备份学习记录','lock')+jump('restore','从备份恢复','replay')+jump('edits','单独导出纠错','edit'):''}
 <small id="space">${h(storage)}</small><p>请定期备份。浏览器清理可能移除全部数据。备份不含教材及 MP3。</p>
 ${b('persist','申请持久存储','mint')}
 </section><section class="panel"><h2>离线与安装</h2><p id="offline">${offline?'应用已缓存，可离线打开':'应用缓存暂未就绪，请联网后刷新'}</p>${help()}</section>
 ${pack?`<section class="panel tools">${b('wipe','重置学习数据','danger')+b('reset','清空全部本地数据','danger')}</section>`:''}
 </div></div>`
}
async function storageInfo(){
 const info=await navigator.storage?.estimate?.(), keep=await navigator.storage?.persisted?.()
 storage=(info?'本站使用 '+bytes(info.usage)+' / '+bytes(info.quota)+' · ':'')+(keep?'持久存储已启用':'未获持久存储或设备不支持')
 if($('#space')) $('#space').textContent=storage
}
function download(file,obj){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(obj)],{type:'application/json'}))
 a.download='vitamin-'+file+'-'+day()+'.json';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
async function persist(){
 try{if(!await navigator.storage?.persist?.())notify('未获持久存储或设备不支持，请定期备份')
 else notify('持久存储已启用')}catch{notify('请定期备份，本设备无法申请持久存储')}
 await storageInfo()
}


function range(key){
 const [book,chapter='',lesson='']=key.split('-')
 go('book')
 Object.assign(f,{book,chapter,lesson})
 render()
 if(matchMedia('(max-width:800px)').matches) $('.library section').scrollIntoView()
}
function diagnose(){
 go('home')
 modal('首页布局诊断','<pre id="layoutInfo"></pre>')
 const info=$('#layoutInfo'), vv=window.visualViewport
 let worker='等待响应'
 const fmt=n=>n==null?'—':Math.round(n*100)/100
 function measure(){
  const css=getComputedStyle(root)
  const mode=navigator.standalone?'iOS standalone':['standalone','fullscreen','minimal-ui','browser'].find(m=>matchMedia('(display-mode:'+m+')').matches)
  const lines=[
   '应用 5.2 · CSS '+(css.getPropertyValue('--css-version')||'旧版或未加载')+' · SW '+worker,
   '模式 '+(mode||'未知')+' · '+root.dataset.size+' · '+css.fontSize,
   'inner '+innerWidth+' × '+innerHeight+' · DPR '+devicePixelRatio,
   'screen '+screen.width+' × '+screen.height,
   'visualViewport '+fmt(vv?.width)+' × '+fmt(vv?.height)+' · scale '+fmt(vv?.scale),
   'CSS '+css.getPropertyValue('--layout')+' · '+(matchMedia('(orientation:portrait)').matches?'竖屏':'横屏'),
   '匹配 ≥ '+[0,700,940,1400].filter(n=>matchMedia('(min-width:'+n+'px)').matches).join(' / '),
   '元素  宽度 (占视口) · max-width'
  ]
  for(const s of ['html','body','header','.wrap','main','main .grid','.hero','.welcome','nav','nav>div']){
   const el=$(s)
   if(!el)continue
   const width=el.getBoundingClientRect().width
   lines.push(s+' '+fmt(width)+' ('+fmt(width*100/innerWidth)+'%) · '+getComputedStyle(el).maxWidth)
  }
  info.textContent=lines.join('\n')
 }
 const change=()=>requestAnimationFrame(measure)
 const reply=e=>{if(e.data?.shellVersion){worker=e.data.shellVersion;measure()}}
 window.addEventListener('resize',change)
 vv?.addEventListener('resize',change)
 navigator.serviceWorker?.addEventListener('message',reply)
 navigator.serviceWorker?.controller?.postMessage('layout-version')
 dialog.addEventListener('close',()=>{
  window.removeEventListener('resize',change)
  vv?.removeEventListener('resize',change)
  navigator.serviceWorker?.removeEventListener('message',reply)
 },{once:true})
 measure()
}

async function action(a,k,target){
 switch(a){
 case 'diagnose':return diagnose()
 case 'go':return go(k)
 case 'theme':return preference('theme',target.title.includes('深')?'dark':'light')
 case 'update':waiting?.postMessage('activate');return
 case 'switch':return modal('切换教材',books.map(([n,t])=>b('book','维他命韩国语 · '+t+(p.book===n?'　✓':''),'lesson',n)).join(''))
 case 'book':dialog.close();return preference('book',+k)
 case 'audio':return go('audio')
 case 'range':return range(k)
 case 'unit':return range(unit(lookup(k)))
 case 'clearFilters':return go('book')
 case 'special':go('book');f.book='';f.state=k;return render()
 case 'more':f.limit+=50;$('#list').innerHTML=wordList();return
 case 'detail':return detail(k)
 case 'close':return dialog.close()
 case 'edit':return edit(k)
 case 'original':{
   if(!confirm2('移除此词的个人纠错？'))return
   const edits={...u.edits};delete edits[k];await save({...u,edits});render();return detail(k)
 }
 case 'speak':case 'slow':return speak(lookup(k).korean,a==='slow'||p.slow)
 case 'star':case 'hard':{
   const key=a==='star'?'stars':'hard',map={...u[key]}
   if(map[k])delete map[k];else map[k]=true
   await save({...u,[key]:map})
   if(dialog.open)detail(k)
   if(tab==='book')$('#list').innerHTML=wordList()
   else render()
   return
 }
 case 'resume':return nextCard()
 case 'new':return start(plan().filter(w=>!st.states.has(gid(w))),'学习新词',fresh>=p.goal?p.goal:p.goal-fresh)
 case 'review':refresh();return due.length?start(due,'到期复习'):notify('目前没有到期的学习组')
 case 'rangeStudy':{
   const a=filtered().filter(w=>!w.optional||p.optional||f.type==='章末附项'||f.lesson==='0')
   return start(a,'指定范围',p.goal,true)
 }
 case 'allPractice':return start(plan(),'范围练习',p.goal,true)
 case 'drill':return start(words.filter(w=>k==='错词'?st.errors.has(oid(w)):u[k==='收藏'?'stars':'hard'][oid(w)]),k+'专项')
 case 'flip':return reveal()
 case 'grade':return grade(+k)
 case 'choice':return reveal(answers[+k]===(frontKo(u.session)?current().chinese:current().korean))
 case 'next':
   if(!u.session.feedback)return
   await save({...u,session:{...u.session,feedback:null}})
   return nextCard()
 case 'undo':{
   const prev=u.session.undo
   if(!prev||prev.event!==u.events.at(-1)?.id || !confirm('撤销最近一次作答并返回该词？'))return
   await save({...u,events:u.events.slice(0,-1),session:{...prev,undo:null}});return nextCard()
 }
 case 'date':{
   const d=st.daily.get(k)
   return modal(k,`<p>新学 ${d?.fresh.size||0} 组 · 到期复习 ${d?.review.size||0} 组</p><p>作答 ${d?.attempts||0} 次 · 正确 ${d?.correct||0} 次</p>`)
 }
 case 'backup':return download('backup',backup(u,pack))
 case 'edits':return download('edits',{data_version:pack.data_version,edits:u.edits})
 case 'pack':case 'restore':case 'mp3':case 'folder':return $('#'+a).click()
 case 'persist':return persist()
 case 'wipe':case 'reset':{
   const reset=a==='reset'
   if(!confirm2(reset?'清空当前站点的教材、音频、学习记录、偏好、纠错？':'重置学习记录、收藏、生词、错词和队列？保留教材、音频、纠错和设置。'))return
   await save(reset?empty():{...empty(),prefs:p,edits:u.edits},{reset})
   if(reset)resetAudio()
   f=blankFilters()
   return go('home')
 }
 default:return mediaAction(a,k,pack,render,confirm2)
 }
}
async function loadFile(type,files){
 if(!files.length)return
 if(['mp3','folder'].includes(type)) return importFiles(files,pack,render,confirm2)
 const data=JSON.parse((await files[0].text()).replace(/^\uFEFF/,''))
 if(type==='pack'){
   validate(data,pack)
   if(pack && pack.data_version===data.data_version)return notify('相同版本已导入，记录保持不变')
   if(pack&&!confirm2('更新教材至 v'+data.data_version+'？保留记录、收藏和纠错。'))return
   const user=pack?restore(backup(u,pack),data):u
   await save(user,{pack:data})
   f=blankFilters();go('home');notify('六册教材已导入')
   await persist()
 }else{
   const v=restore(data,pack)
   if(!confirm2('用备份替换学习记录、个人纠错及偏好？'))return
   await save(v);f=blankFilters();go('home');notify('已恢复 '+u.events.length+' 次作答')
 }
}
async function guard(fn){
 if(busy)return
 busy=true
 try{await fn()}catch(e){
   notify(e.name==='QuotaExceededError'?'设备存储不足，请释放空间后重试':e instanceof SyntaxError?'JSON 损坏，未更改数据':e.message)
 }finally{busy=false}
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-act]')
 if(el)guard(()=>action(el.dataset.act,el.dataset.key,el))
})
document.addEventListener('input',e=>{
 if(e.target.id==='query'){f.q=e.target.value;f.limit=50;$('#list').innerHTML=wordList()}
})
document.addEventListener('change',e=>guard(async()=>{
 const o=e.target,k=o.dataset.field
 if(o.type==='file'){
   const files=Array.from(o.files);o.value=''
   return loadFile(o.id,files)
 }
 if(!k||changeMedia(k,o.value,render))return
 if(k==='uiSize'){
   root.dataset.size=o.value
   try{localStorage.setItem(sizeKey,o.value)}catch{notify('当前浏览器无法保存界面大小')}
   return
 }
 if(k.startsWith('f.')){
   f[k.slice(2)]=o.value;f.limit=50
   if(k==='f.book')f.chapter=f.lesson=''
   return render()
 }
 if(k==='span'){span=+o.value;return render()}
 if(k==='goal'&&(!o.value||!o.validity.valid)){o.value=p.goal;return notify('每日目标为 1 到 500 的整数')}
 return preference(k,k==='goal'?+o.value:k==='reverse'?o.value==='true':o.type==='checkbox'?o.checked:o.value)
}))
document.addEventListener('submit',e=>{
 e.preventDefault()
 guard(async()=>{
   if(e.target.id==='spell')return reveal(spellings(current().korean).includes(normalize($('#answer').value)))
   if(e.target.id==='edit'){
     const k=e.target.dataset.key, values=Object.fromEntries(new FormData(e.target))
     if(!values.chinese.trim()||!values.part_of_speech.trim()) return notify('请填写释义和词性')
     if(!(u.edits[k]?confirm2('覆盖之前的个人纠错？'):confirm('确认保存个人版本？原教材不受影响。')))return
     await save({...u,edits:{...u.edits,[k]:values}})
     render();detail(k)
   }
 })
})
document.addEventListener('keydown',e=>{
 if(dialog.open||tab!=='study'||!pending()||e.repeat||e.isComposing||e.target.closest('input,textarea,select,button'))return
 const btn=e.code==='Space'? $('[data-act="flip"],[data-act="next"]'):document.querySelectorAll('[data-act="grade"],[data-act="choice"]')[+e.key-1]
 if(btn){e.preventDefault();btn.click()}
})
document.addEventListener('dragover',e=>e.preventDefault())
document.addEventListener('drop',e=>{e.preventDefault();if(e.target.closest('.drop'))guard(()=>loadFile('pack',e.dataTransfer.files))})
async function register(){
 if(!('serviceWorker' in navigator))return
 const sw=navigator.serviceWorker
 const reg=await sw.register('./sw.js')
 const prompt=worker=>{waiting=worker;$('#update').hidden=false}
 if(reg.waiting)prompt(reg.waiting)
 reg.addEventListener('updatefound',()=>{
   const w=reg.installing
   w.addEventListener('statechange',()=>{if(w.state==='installed'&&sw.controller)prompt(w)})
 })
 sw.addEventListener('controllerchange',()=>{if(waiting)location.reload()})
 await sw.ready
 offline=true
 if($('#offline'))$('#offline').textContent='应用已缓存，可离线打开'
}
async function init(){
 try{document.documentElement.dataset.theme=JSON.parse(localStorage.getItem(logKey))?.theme||'system'}catch{}
 ;[pack,u]=await openDB()
 await syncFiles()
 refresh()
 f=blankFilters()
 render()
 register().catch(()=>notify('离线缓存不可用，请使用 HTTPS 或 localhost'))
 setInterval(()=>{if(!busy&&!dialog.open&&['home','chart','cards'].includes(tab)&&pack&&!document.querySelector('details[open]')){refresh();render()}},60000)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!busy&&['home','chart','cards'].includes(tab)&&pack){refresh();render()}})
}
init().catch(e=>{main.textContent='无法打开本机数据库，请检查浏览器存储权限。'+e.message;console.error(e)})


