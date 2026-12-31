const uid=()=>crypto.randomUUID(), enc=s=>new TextEncoder().encode(s)
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('')
async function hash(code,salt=uid()){
 const k=await crypto.subtle.importKey('raw',enc(code),'PBKDF2',false,['deriveBits'])
 return salt+':'+hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc(salt),iterations:100000},k,256))
}
const check=(v,m='Accès refusé')=>{if(!v)throw Error(m)}
export default {fetch(r,env){return env.BOOK.get(env.BOOK.idFromName('fr')).fetch(r)}}
export class Book{
 constructor(state){
 this.state=state
 this.sql=(q,...p)=>[...state.storage.sql.exec(q,...p)]
 this.sql('CREATE TABLE IF NOT EXISTS groups_data(id TEXT PRIMARY KEY, label TEXT UNIQUE, data TEXT)')
 this.sql("UPDATE OR IGNORE groups_data SET label=? WHERE id='paris' AND label=?", 'Paris · Betta Mouangue','Paris · Betta Mouange')
 this.sql('CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, scope TEXT, expires INTEGER)')
 this.sql('CREATE TABLE IF NOT EXISTS limits(ip TEXT PRIMARY KEY, n INTEGER, expires INTEGER)')
 }
 async fetch(r){
 const sql=this.sql,headers={'Cache-Control':'no-store'}
 const pages=r.headers.get('Origin')==='https://simonmmn.github.io'
 if(pages){
 Object.assign(headers,{'Access-Control-Allow-Origin':'https://simonmmn.github.io','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Expose-Headers':'X-Sangat-Session','Vary':'Origin'})
 if(r.method==='OPTIONS')return new Response(null,{status:204,headers})
 }
 const send=x=>Response.json(x,{headers})
 try{
 check(r.method==='POST'&&(pages||r.headers.get('Origin')===new URL(r.url).origin)&&r.headers.get('Content-Type')==='application/json')
 const raw=await r.text();check(raw.length<50000)
 const b=JSON.parse(raw),{op,g='paris',id,pid}=b,now=Date.now()
 const str=(k,req=true)=>{let v=String(b[k]??'').trim();check(v.length<=200&&(!req||v),'Champ invalide');return v}
 const token=pages?(r.headers.get('Authorization')?.match(/^Bearer ([a-f0-9-]+)$/)?.[1]||''):r.headers.get('Cookie')?.match(/(?:^|; )sid=([a-f0-9-]+)/)?.[1]||''
 const cookie=t=>pages?(headers['X-Sangat-Session']=t||'logout'):headers['Set-Cookie']='sid='+t+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+(t?14400:0)
 const session=scope=>{let t=uid();sql('delete from sessions where token=? or expires<=?',token,now);sql('insert into sessions values(?,?,?)',t,scope,now+14400000);cookie(t)}
 const read=k=>JSON.parse(sql('select data from groups_data where id=?',k)[0]?.data||'null')
 const save=(k,d)=>sql('update groups_data set data=? where id=?',JSON.stringify(d),k)
 const add=(k,label,d)=>sql('insert into groups_data values(?,?,?)',k,label,JSON.stringify(d))
 if(op==='init'){
 check(!read('root')&&hex(await crypto.subtle.digest('SHA-256',enc(b.key)))==='94323a9e80354ebaf2f4d929dc7df9c53e09a58cabb9468c7c710ffe8c9020f5')
 const root=b.root,pass=b.code
 this.state.storage.transactionSync(()=>{add('root','', {pass:root});add('paris','Paris · Betta Mouangue',{pass,people:b.people,events:b.events})})
 return send({})
 }
 if(!read('root'))return send({setup:true})
 if(op==='logout'){sql('delete from sessions where token=?',token);cookie('');return send({})}
 if(['login','create','join'].includes(op)){
 const ip=(r.headers.get('CF-Connecting-IP')||'local')+op
 sql('delete from limits where expires<=?',now)
 check(sql('insert into limits values(?,1,?) on conflict(ip) do update set n=n+1 returning n',ip,now+600000)[0].n<=({login:12,create:4,join:150})[op],'Réessayez dans dix minutes.')
 }
 if(op==='create'){
 check(str('code').length>=12,'12 caractères minimum')
 const k=uid(),pass=await hash(str('code'))
 add(k,str('label'),{pass,people:[],events:[]});session(k);return send({g:k})
 }
 check(typeof g==='string'&&g!=='root')
 const d=read(g);check(d)
 const scope=sql('select scope from sessions where token=? and expires>?',token,now)[0]?.scope
 const root=scope==='root',admin=root||scope===g
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date())
 const e=d.events.find(x=>x.id===id),p=d.people.find(x=>x.id===pid)
 if(op==='login'){
 const k=b.super?'root':g,pass=read(k).pass
 check(await hash(str('code'),pass.split(':')[0])===pass&&read(k).pass===pass,'Code incorrect')
 session(k);return send({})
 }
 if(op==='view')return send({groups:sql("select id,label from groups_data where id!='root' order by label"),today,admin,root,
 events:d.events.map(({ids,...x})=>({...x,n:ids.length,ids:admin?ids:[]})),
 people:admin?d.people:[]})
 if(op==='password'){
 check(admin&&(!b.super||root)&&str('code').length>=12,'Vérifiez les droits et la longueur du code')
 const k=b.super?'root':g,pass=await hash(str('code'))
 check(sql('select scope from sessions where token=?',token)[0]?.scope===scope)
 const current=read(k);current.pass=pass;save(k,current);sql('delete from sessions where scope=?',k);return send({})
 }
 check(admin)
 const person=()=>{
 let first=str('first'),last=str('last',!admin),email=str('email',!admin)
 check(!email||/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email),'Adresse e-mail invalide')
 const initiated=b.initiated===undefined?(p?.initiated??true):b.initiated==='yes'
 const phone=b.phone===undefined?(p?.phone??''):str('phone',false)
 return {first,last,email,initiated,phone}
 }
 if(op==='deleteEvent'){
 check(e&&id,'Satsang introuvable')
 check(b.confirmed===true && b.snapshot===JSON.stringify([e.date,e.time,e.place,e.theme,e.ids]),'Satsang modifié. Actualisez la page avant de confirmer.')
 d.events=d.events.filter(x=>x.id!==id)
 }else if(op==='event'){
 const date=str('date');check(/^\d{4}-\d\d-\d\d$/.test(date)&&new Date(date).toISOString().startsWith(date))
 const fields={date,time:str('time',false),place:str('place',!e),theme:str('theme',!e)}
 if(e)Object.assign(e,fields);else d.events.push({...fields,id:uid(),ids:[]})
 }else if(op==='edit'&&p)Object.assign(p,person(),{note:str('note',false)})
 else if(op==='remove'&&e&&p){
 const duplicate=p.note?.startsWith('Doublon possible')&&!p.email&&!p.phone&&d.people.some(q=>q.id!==pid&&q.first===p.first&&q.last===p.last&&e.ids.includes(q.id))
 e.ids=e.ids.filter(x=>x!==pid)
 if(duplicate&&!d.events.some(x=>x.ids.includes(pid)))d.people=d.people.filter(x=>x.id!==pid)
 }
 else if(op==='join'&&e&&e.date<=today){
 let key=pid
 if(!pid){
 const x=person();check(!x.email||!d.people.some(y=>y.email.toLowerCase()===x.email.toLowerCase()),'Vérifiez auprès du responsable ou utilisez Déjà venu.')
 key=uid();d.people.push({...x,id:key})
 }else check(p&&(admin||!p.note))
 if(!e.ids.includes(key))e.ids.push(key)
 e.missing=false
 }else check(false)
 save(g,d);return send({})
 }catch(err){return send({error:/^[A-ZÉÀ][^:]{0,80}$/.test(err.message)&&!/(SQL|Error|constraint)/i.test(err.message)?err.message:'Opération impossible. Vérifiez les champs et le nom du groupe.'})}
 }
}
