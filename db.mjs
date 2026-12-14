import {empty,defaults,unit,track,oid,gid,summarize} from './study.mjs'
const check=(ok,msg='文件结构或关联不正确')=>{if(!ok) throw Error(msg)}
const pos=n=>Number.isSafeInteger(n)&&n>0
const str=s=>typeof s==='string'&&s.trim().length>0
const id=s=>str(s)&&/^[a-zA-Z0-9][\w-]*$/.test(s)&&!(s in Object.prototype)
function index(rows,key){
  const map=new Map()
  for(const row of rows){
    const k=key(row)
    check(id(k)&&!map.has(k),'编号缺失或重复')
    map.set(k,row)
  }
  return map
}
export function validate(p,old){
  check(p?.schema_version===1 && pos(p.data_version),'请选择兼容的私有数据包')
  if(old) check(p.data_version>=old.data_version,'不能降级教材')
  const expected={words:3915,contents:120,chapters:30,groups:3915,tracks:406,distinct:3417,optional:273,available:400}
  for(const k in expected){
    check(pos(p.counts?.[k]) && (p.data_version!==2026121401 || expected[k]===p.counts[k]),'数量校验失败 '+k)
    if(!['distinct','optional','available'].includes(k))
      check(Array.isArray(p[k]) && p[k].length===p.counts[k],'行数不符 '+k)
  }
  const chapter=r=>[r.book_id,r.chapter].join('-')
  const cs=index(p.chapters,chapter), ls=index(p.contents,unit), gs=index(p.groups,oid)
  const ws=index(p.words,oid), ts=index(p.tracks,track)
  index(p.contents,r=>r.unit)
  index(p.words,r=>r.word_id)
  const totals=new Map(), count=k=>totals.set(k,(totals.get(k)||0)+1)
  for(const c of cs.values()) check(pos(c.book_id)&&c.book_id<=6&&pos(c.chapter)&&str(c.chapter_title))
  for(const l of ls.values()){
    check(cs.get(chapter(l))?.chapter_title===l.chapter_title && str(l.lesson_title) && pos(l.first)&&pos(l.last)&&l.last>=l.first)
    check(pos(l.book_id)&&pos(l.chapter)&&(pos(l.lesson)||l.lesson===0))
  }
  for(let b=1;b<=6;b++) for(let c=1;c<=5;c++) for(let l=0;l<=3;l++)
    check(ls.has([b,c,l].join('-')),'六册目录不完整')
  for(const t of ts.values()){
    check(ls.has(unit(t)) && pos(t.audio_track) && pos(t.book_id) && pos(t.chapter)&&Number.isInteger(t.lesson)
      && str(t.audio_type)&&str(t.verification)&&pos(t.textbook_page))
    check(t.audio_path===null || (str(t.audio_path)&&/^教材录音\/[^:]+\.mp3$/i.test(t.audio_path)&&!t.audio_path.includes('..')))
  }
  for(const w of ws.values()){
    const l=ls.get(unit(w)), g=gs.get(oid(w))
    check(l && g && w.book_id===l.book_id && w.chapter===l.chapter && w.lesson===l.lesson &&
      w.chapter_title===l.chapter_title && w.lesson_title===l.lesson_title && w.optional===(w.lesson===0),'教材位置不符')
    check(id(gid(w)) && id(w.sense_id) && ['sense_id','book_id','learning_group_id','korean','chinese','part_of_speech'].every(k=>g[k]===w[k])
      && (g.previous_group_id===null||id(g.previous_group_id)),'学习组与词表不符')
    check(['korean','chinese','part_of_speech','source','review_status','book_name','group_status'].every(k=>str(w[k]))
      && ['核心词汇','补充词汇'].includes(w.word_type)&&pos(w.textbook_page)&&pos(w.pdf_page))
    for(const k of ['english','example_ko','example_zh','notes']) check(w[k]===null||typeof w[k]==='string')
    check(w.audio_track===null || ts.has(track(w)))
    count(unit(w)); count(chapter(w))
  }
  for(const [k,r] of [...cs,...ls]) check((totals.get(k)||0)===r.total,'章课统计不一致')
  check(new Set(p.words.map(gid)).size===p.counts.distinct && p.words.filter(w=>w.optional).length===p.counts.optional &&
    p.tracks.filter(t=>t.audio_path).length===p.counts.available)
  if(old){
    for(const w of old.words){
      const next=ws.get(oid(w))
      check(next && unit(next)===unit(w) && (gid(next)===gid(w)||gs.get(oid(w)).previous_group_id===gid(w)),'旧位置缺失或学习组迁移未声明')
    }
    for(const t of old.tracks) check(ts.get(track(t))?.audio_path===t.audio_path,'音轨映射变动，请先核实')
    if(p.data_version===old.data_version) check(JSON.stringify(p)===JSON.stringify(old),'内容变化需提升数据版本')
  }
  return p
}
export function backup(profile,pack){
  return {backup_version:1,data_version:pack.data_version,created:new Date().toISOString(),profile,
    memory:Object.fromEntries(summarize(profile.events).states)}
}
export function restore(b,pack){
  check(b?.backup_version===1 && pos(b.data_version)&&b.data_version<=pack.data_version,'请检查备份版本，必要时先更新教材')
  const v=b.profile, refs=index(pack.groups,oid), out=empty()
  for(const k of Object.keys(defaults)){
    const f=v.prefs[k]
    check(typeof f===typeof defaults[k])
    out.prefs[k]=f
  }
  const p=out.prefs
  check(pos(p.book)&&p.book<=6&&pos(p.goal)&&p.goal<=500 && ['all','book'].includes(p.scope)
    && ['all','核心词汇','补充词汇'].includes(p.kind) && ['system','light','dark'].includes(p.theme)
    && ['card','zh','ko','spell'].includes(p.mode))
  for(const key of ['stars','hard','edits']){
    check(v[key] && typeof v[key]==='object'&&!Array.isArray(v[key]))
    for(const [k,f] of Object.entries(v[key])){
      check(refs.has(k))
      if(key==='edits'){
        check(str(f.chinese)&&str(f.part_of_speech)&&typeof f.notes==='string')
        out.edits[k]={chinese:f.chinese,part_of_speech:f.part_of_speech,notes:f.notes}
      }else{check(f===true); out[key][k]=true}
    }
  }
  check(Array.isArray(v.events))
  index(v.events,e=>e.id)
  for(const e of v.events){
    const g=refs.get(e.occ)
    check(g && (e.group===gid(g)||e.group===g.previous_group_id && id(e.group))
      && pos(e.time)&&e.time<8e15&&/^\d{4}-\d\d-\d\d$/.test(e.day) && [0,1,2,3].includes(e.grade))
    out.events.push({...e,group:gid(g)})
  }
  if(v.session){
    const s=v.session
    check(['card','zh','ko','spell'].includes(s.mode)&&str(s.label)&&pos(s.total)&&typeof s.reverse==='boolean'&&
      Array.isArray(s.queue)&&Array.isArray(s.answered)&&[...s.queue,...s.answered].every(k=>refs.has(k))
      && Number.isInteger(s.correct)&&s.correct>=0&&s.correct<=s.answered.length)
    if(s.feedback)check(s.answered.at(-1)===s.feedback.key && refs.has(s.feedback.key) && str(s.feedback.message))
    out.session={...s,undo:null}
  }
  return out
}
let db,revision
const read=req=>new Promise((resolve,reject)=>{
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
})
export async function openDB(){
  const req=indexedDB.open('vitamin:'+new URL('.',location.href).pathname,1)
  req.onupgradeneeded=()=>{
    req.result.createObjectStore('data')
    req.result.createObjectStore('audio')
    req.result.createObjectStore('sizes')
  }
  db=await read(req)
  const store=db.transaction('data').objectStore('data')
  const [pack,user,rev]=await Promise.all(['pack','profile','revision'].map(k=>read(store.get(k))))
  revision=rev??0
  return [pack,user||empty()]
}
export const sizes=()=>read(db.transaction('sizes').objectStore('sizes').getAll())
export const audioFile=k=>read(db.transaction('audio').objectStore('audio').get(k))
export function commit({profile,pack,audio=[],reset=false}){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['data','audio','sizes'],'readwrite'), d=tx.objectStore('data')
    let problem
    tx.onabort=()=>reject(problem||tx.error||Error('保存失败'))
    tx.oncomplete=()=>{revision++;resolve()}
    const req=d.get('revision')
    req.onsuccess=()=>{
      try{
        check((req.result??0)===revision,'其他窗口已修改数据，请刷新本页')
        if(reset) for(const name of tx.objectStoreNames) tx.objectStore(name).clear()
        if(pack) d.put(pack,'pack')
        if(profile) d.put(profile,'profile')
        for(const [key,file] of audio){
          const a=tx.objectStore('audio'), s=tx.objectStore('sizes')
          if(file){a.put(file,key);s.put({key,size:file.size,name:file.name},key)}
          else{a.delete(key);s.delete(key)}
        }
        d.put(revision+1,'revision')
      }catch(e){problem=e;tx.abort()}
    }
  })
}
