export const defaults = {
  book:1, goal:20, scope:'book', kind:'all', optional:false, auto:false, slow:false,
  mode:'card', reverse:false, random:false, theme:'system'
}
export const empty = () => ({prefs:{...defaults}, events:[], stars:{}, hard:{}, edits:{}, session:null})
export const gid = w => w.learning_group_id
export const oid = w => w.occurrence_id
export const unit = w => [w.book_id,w.chapter,w.lesson].join('-')
export const track = t => t.book_id+'-'+t.audio_track
export function day(t=Date.now(),offset=0){
  const d=new Date(t)
  d.setDate(d.getDate()+offset)
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export function schedule(old, grade, time){
  if(![0,1,2,3].includes(grade) || !Number.isFinite(time)) throw Error('无效反馈')
  const last=Math.max(time,old?.last??0)
  const ease=Math.min(3,Math.max(1.3,(old?.ease??2.4)+[-.25,-.15,0,.15][grade]))
  const prev=old?.interval??0
  const interval=Math.min(3650,[0,1,prev?Math.max(2,Math.round(prev*ease)):1,
    prev?Math.max(4,Math.ceil(prev*ease*1.35)):4][grade])
  const due=new Date(last)
  if(interval) due.setDate(due.getDate()+interval)
  else due.setTime(last+600000)
  return {last,due:+due,ease,interval,grade,reps:(old?.reps||0)+1,
    lapses:(old?.lapses||0)+(grade===0?1:0),status:grade<2?'学习中':interval>=21?'已掌握':'复习中'}
}

// Events are the source of truth. Replaying also supports undo and explicit group migrations.
export function summarize(events){
  const states=new Map(), done=new Set(), errors=new Set(), daily=new Map(), seen=new Set()
  let correct=0
  for(const e of events){
    if(seen.has(e.id)) continue
    seen.add(e.id)
    const old=states.get(e.group)
    states.set(e.group,schedule(old,e.grade,e.time))
    done.add(e.occ)
    if(e.grade===0) errors.add(e.occ)
    if(e.grade>=2) correct++
    const d=e.day
    if(!daily.has(d)) daily.set(d,{fresh:new Set(),review:new Set(),attempts:0,correct:0})
    const row=daily.get(d)
    row.attempts++
    row.correct+=+(e.grade>=2)
    if(!old) row.fresh.add(e.group)
    else if(e.time>=old.due && !row.fresh.has(e.group)) row.review.add(e.group)
  }
  return {states,done,errors,daily,correct}
}
export function unique(words,key=gid){
  const seen=new Set()
  return words.filter(w=>!seen.has(key(w)) && seen.add(key(w)))
}
export function shuffle(a){
  a=a.slice()
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[a[i],a[j]]=[a[j],a[i]]
  }
  return a
}
export const normalize = s => s.normalize('NFC').trim().replace(/[。.!！?？,，…~～]+$/u,'').trim().replace(/\s+/gu,' ')
export function spellings(s){
  const a=s.split(/[\/／]/u).map(normalize)
  if(a.some(v=>!v || /[^가-힣0-9a-zA-Z ]/u.test(v)) || /[이가은는을를]\/[이가은는을를] /u.test(s)) return []
  return a
}
export function choices(word,words,side){
  const front=side==='korean'?'chinese':'korean'
  const parts=s=>s.split(/[,，、;；/／]/u).map(v=>normalize(v).toLowerCase()).filter(Boolean)
  const exclude=new Set()
  for(const w of words) if(gid(w)===gid(word)||normalize(w[front])===normalize(word[front]))
    for(const s of parts(w[side])) exclude.add(s)
  const result=[word[side]]
  for(const w of shuffle(words)){
    const bits=parts(w[side])
    if(!bits.length || bits.some(v=>exclude.has(v)) || gid(w)===gid(word)) continue
    result.push(w[side])
    bits.forEach(v=>exclude.add(v))
    if(result.length===4) break
  }
  return shuffle(result)
}
export function advance(session,grade){
  const s=structuredClone(session), id=s.queue.shift()
  if(!id) throw Error('本轮已结束')
  if(!grade && !s.answered.includes(id)) s.queue.splice(3,0,id)
  s.answered.push(id)
  s.correct+=+(grade>=2)
  return s
}
