const $=q=>document.querySelector(q), main=$('main'), dialog=$('dialog'),esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let g=localStorage.group||'paris',id='',page='Accueil',month='',period=10,D,events,people,admin,meeting,actions=[],timer
const btn=(label,fn,cls='')=>'<button type="button" class="'+cls+'" data-i="'+(actions.push(fn)-1)+'">'+label+'</button>'
document.onclick=e=>{let b=e.target.closest('[data-i]');if(b)actions[b.dataset.i]()}
function notice(s){clearTimeout(timer);$('[role=status]').textContent=s;timer=setTimeout(()=>$('[role=status]').textContent='',3500)}
async function api(op,args={}){
 const pages=location.origin==='https://simonmmn.github.io'
 const headers={'Content-Type':'application/json'}
 if(pages&&sessionStorage.sangatToken)headers.Authorization='Bearer '+sessionStorage.sangatToken
 const res=await fetch(pages?'https://sangat-france.simon-minyem-mi-ngui-cbe.workers.dev/api':'/api',{method:'POST',credentials:pages?'omit':'same-origin',headers,body:JSON.stringify({op,g,id,...args})})
 const fresh=res.headers.get('X-Sangat-Session')
 if(pages&&fresh)sessionStorage.sangatToken=fresh==='logout'?'':fresh
 const data=await res.json()
 if(data.error)throw Error(data.error)
 return data
}
const date=(d,options={dateStyle:'long'})=>new Date(d+'T12:00:00').toLocaleDateString('fr-FR',options)
const field=(key,title,val='',type='text',required=false)=>'<label>'+title+'<input autocomplete="off" name="'+key+'" type="'+type+'" value="'+esc(val)+'" '+(required?'required':'')+' maxlength="200"></label>'
const pass=field('code','Code administrateur','','password',true)
function pop(title,body,submit,caption='Enregistrer'){
 dialog.innerHTML=btn('×',()=>dialog.close(),'close')+'<h2>'+esc(title)+'</h2><form autocomplete="off">'+body+'<output></output>'+(submit?'<button class="primary">'+caption+'</button>':'')+'</form>'
 dialog.showModal()
 $('form').onsubmit=async ev=>{ev.preventDefault();let f=ev.target;const data=Object.fromEntries(new FormData(f));if(ev.submitter)ev.submitter.disabled=true
 try{await submit(data)}catch(err){f.querySelector('output').textContent=err.message;if(ev.submitter)ev.submitter.disabled=false}}
}
async function mutate(op,b={},msg='Modifications enregistrées'){
 try{let r=await api(op,b);dialog.close()
 if(op==='create'){localStorage.group=g=r.g;id='';page='Accueil'}
 if(op==='logout'){id='';page='Accueil'}
 if(op==='login'&&!id)page='Administration'
 if(op==='event'||op==='deleteEvent'){month=b.date.slice(0,7);page=b.date<D.today?'Satsangs précédents':'Accueil';id=''}
 await load();notice(msg)
 }catch(e){if(dialog.open)$('output').textContent=e.message;else notice(e.message);let s=$('form button.primary');if(s)s.disabled=false}
}
function login(){pop('Administration',pass+'<label><input type="checkbox" name="super"> Superadministrateur</label><p>Le code local ouvre uniquement le groupe sélectionné.</p>',b=>mutate('login',b,'Connexion réussie'),'Se connecter')}
function create(){pop('Créer un nouveau satsang',pass+'<p>Choisissez un code unique de 12 caractères minimum.</p>'+field('label','Ville et responsable (public)','','text',true),b=>mutate('create',b,'Groupe créé'),'Créer le groupe')}
function deleteEvent(e){
 const title=[date(e.date),e.time,e.theme,e.place].filter(Boolean).join(' · ')
 const message=e.n?('La suppression effacera aussi '+e.n+' présence'+(e.n>1?'s':'')+' de l’historique et des statistiques. '):'Aucune présence enregistrée. '
 const snapshot=JSON.stringify([e.date,e.time,e.place,e.theme,e.ids])
 pop('Supprimer ce satsang ?', '<p><b>'+esc(title)+'</b></p><p>'+message+'Les fiches des participants seront conservées.</p><p>Cette action est irréversible.</p>'+btn('Annuler',()=>dialog.close()),()=>mutate('deleteEvent',{id:e.id,date:e.date,confirmed:true,snapshot},'Satsang supprimé'),'Supprimer définitivement')
}
function edit(e={}){
 pop(e.id?'Modifier le satsang':'Programmer un satsang',field('date','Date',e.date||D.today,'date',true)+field('time','Heure de Paris',e.time,'time')+field('place','Lieu',e.place,'text',!e.id)+field('theme','Thème',e.theme,'text',!e.id),b=>mutate('event',{...b,id:e.id||''}))
}
function go(next,which=''){page=next;id=which;dialog.close();render();window.scrollTo(0,0)}
const detail=e=>go('Rencontre',e.id)
const count=e=>e.missing?'Non renseigné':e.n+' présence'+(e.n===1?'':'s')
const card=e=>btn('<b>'+date(e.date,{day:'2-digit',month:'short'})+'</b><span>'+esc(e.theme||'Satsang')+'<em>'+esc([date(e.date),e.time,e.place].filter(Boolean).join(' · '))+'</em></span>'+(e.date===D.today?'Aujourd’hui':e.date<D.today?count(e):'')+' ›',()=>detail(e),'item')
const fullname=p=>esc(p.first+' '+p.last)
function directory(list,fn,stats=false){
 return '<input type="search" placeholder="Rechercher un prénom ou un nom" aria-label="Recherche">'+list.map(p=>btn('<span>'+fullname(p)+(p.note?'<em>'+esc(p.note)+'</em>':'')+'</span>'+(stats?events.filter(e=>e.ids.includes(p.id)).length:'')+' ›',()=>fn(p),'item person')).join('')+(list.length?'':'Aucune fiche disponible.')
}
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
document.oninput=ev=>{if(ev.target.type==='search')ev.target.parentElement.querySelectorAll('.person').forEach(x=>x.hidden=!norm(x.textContent).includes(norm(ev.target.value)))}
function profile(p={}){
 const history=events.filter(e=>e.ids.includes(p.id))
 pop(p.id?'Fiche personnelle':'Première visite',field('first','Prénom ou désignation',p.first,'text',true)+field('last','Nom',p.last,'text',!admin)+field('email','Adresse e-mail',p.email,'email',!admin)+field('phone','Numéro de téléphone',p.phone,'tel')+'<label>Initié <select name="initiated"><option value="yes">Oui</option><option value="no" '+(p.initiated===false?'selected':'')+'>Non</option></select></label><p></p>'+(p.id?field('note','Note de vérification',p.note)+'<h3>Participations · '+history.length+'</h3>'+history.map(card).join('')+(meeting?.ids.includes(p.id)?btn('Retirer de cette réunion',()=>confirm('Retirer cette présence ?')&&mutate('remove',{pid:p.id}))+'<p></p>':''):''),b=>mutate(p.id?'edit':'join',{...b,pid:p.id},p.id?'Fiche mise à jour':'Merci, présence enregistrée !'),p.id?'Enregistrer':'Je suis présent')
}
function register(){
 pop('Ajouter une présence','<div class="row">'+btn('Déjà venu',()=>pop('Votre prénom',directory(people.filter(p=>!meeting.ids.includes(p.id)),p=>pop(p.first+' '+p.last,'<p>'+date(meeting.date)+'</p>'+btn('Je suis présent',()=>mutate('join',{pid:p.id},'Merci, présence enregistrée !'),'primary')))),'primary')+btn('Jamais venu',()=>profile())+'</div>')
}
const curves=new Set([0])
function chart(past){
 const groups=new Map()
 for(const e of past){
  const k=period===10?e.id:e.date.slice(0,period)
  if(!groups.has(k))groups.set(k,{date:e.date,sum:0,n:0,max:0})
  const a=groups.get(k)
  a.sum+=e.n;a.n++;a.max=Math.max(a.max,e.n)
 }
 const rows=[...groups.values()].map(a=>({label:a.date.slice(0,period).split('-').reverse().join('/'),v:[a.sum,a.max,a.sum/a.n]}))
 const names=['Total','Maximum','Moyenne'],colors=['#086ca8','#9b4a08','#007765']
 const active=period===10?[0]:[...curves].sort()
 const fmt=x=>x.toLocaleString('fr-FR',{maximumFractionDigits:2})
 let html='<h2>Évolution des présences</h2><div class="row">'+['Par satsang','Par mois','Par an'].map((x,i)=>btn(x,()=>{period=[10,7,4][i];render()},period===[10,7,4][i]?'active':'')).join('')+'</div><p>'+past.reduce((a,e)=>a+e.n,0)+' présences · '+past.length+' satsangs renseignés</p>'
 if(!rows.length)return html
 if(period!==10)html+='<p>Afficher une ou plusieurs courbes par période</p><div class="row">'+names.map((name,i)=>btn('<svg width="16" height="14" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="'+colors[i]+'"/></svg> '+name+(curves.has(i)?' ✓':''),()=>{if(curves.has(i)){if(curves.size>1)curves.delete(i)}else curves.add(i);render()},curves.has(i)?'active':'').replace('<button ','<button aria-pressed="'+curves.has(i)+'" ')).join('')+'</div><p>Le maximum et la moyenne indiquent le nombre de présents par satsang.</p>'
 const w=Math.max(280,Math.min(840,main.clientWidth-64),rows.length*110)
 const x=i=>rows.length===1?w/2:58+i*(w-108)/(rows.length-1)
 const top=Math.max(1,...rows.flatMap(r=>active.map(j=>r.v[j])))
 const y=v=>172-140*v/top
 let svg='<svg class="chart" width="'+w+'" height="212" role="img" aria-label="Présences par période">'
 for(let i=0;i<5;i++){
  const v=top*i/4
  svg+='<path stroke="#d7e8f4" d="M46 '+y(v)+'H'+w+'"/><text font-size="12" fill="#466582" text-anchor="end" x="41" y="'+(y(v)+4)+'">'+fmt(v)+'</text>'
 }
 for(const j of active){
  svg+='<polyline fill="none" stroke="'+colors[j]+'" stroke-width="3" points="'+rows.map((r,i)=>x(i)+','+y(r.v[j])).join(' ')+'"/>'
  rows.forEach((r,i)=>{const v=r.v[j];svg+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="'+(7-active.indexOf(j)*1.6)+'" fill="'+colors[j]+'"><title>'+names[j]+' · '+fmt(v)+'</title></circle>'
  if(active.length===1)svg+='<text x="'+x(i)+'" y="'+(y(v)-12)+'" text-anchor="middle" fill="'+colors[j]+'">'+fmt(v)+'</text>'})
 }
 svg+=rows.map((r,i)=>'<text x="'+x(i)+'" y="200" font-size="14" text-anchor="middle" fill="#134872">'+r.label+'</text>').join('')+'</svg>'
 return html+'<div class="scroll">'+svg+'</div>'+(period===10?'':rows.map(r=>'<div class="item"><b>'+r.label+'</b><span>'+active.map(j=>names[j]+' '+fmt(r.v[j]) ).join(' · ')+'</span></div>').join(''))
}
function render(){
 actions=[]
 const nav=$('nav'),group=$('#group'),label=D.groups.find(x=>x.id===g).label
 const past=events.filter(e=>e.date<D.today),next=events.filter(e=>e.date>=D.today)
 meeting=events.find(e=>e.id===id)
 group.innerHTML='<select aria-label="Groupe">'+D.groups.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===g?'selected':'')+'>'+esc(x.label)+'</option>').join('')+'</select>'
 group.firstChild.onchange=e=>{localStorage.group=e.target.value;location.reload()}
 nav.innerHTML=['Accueil','Satsangs précédents','Statistiques','Administration'].map(x=>btn(x,x==='Administration'&&!admin?login:()=>go(x),page===x?'active':'')).join('')+(admin?btn('Déconnexion',()=>mutate('logout',{},'Session fermée')):'')
 let html=''
 if(meeting){
 let e=meeting
 html=(btn('‹ Retour',()=>go(page==='Rencontre'&&e.date<D.today?'Satsangs précédents':'Accueil')))+'<section><small>'+date(e.date)+' '+esc(e.time)+'</small><h2>'+esc(e.theme||'Satsang')+'</h2><p>'+esc(e.place)+'</p><div class="row">'+(admin?btn('Modifier',()=>edit(e))+btn('Supprimer le satsang',()=>deleteEvent(e)):'')+(admin&&e.date<=D.today?btn('Ajouter une présence',register,'primary'):'')+'</div><h3>'+count(e)+'</h3>'+(admin?people.filter(p=>e.ids.includes(p.id)).map(p=>btn(fullname(p)+(p.note?' ⚑':''),()=>profile(p),'item')).join(''):e.date<=D.today?btn('Consulter la liste · Administration',login):'')+'</section>'
 }else if(page==='Satsangs précédents'){
 month=month||past.at(-1)?.date.slice(0,7)||D.today.slice(0,7)
 html='<h2>Satsangs précédents</h2>'+field('month','Mois et année',month,'month')+(past.filter(e=>e.date.startsWith(month)).map(card).join('')||'<p>Aucune rencontre ce mois-ci.</p>')
 }else if(page==='Statistiques'){
 html='<section>'+chart(events.filter(e=>e.date<=D.today&&!e.missing))+'</section>'+(admin?'<section><h2>Présences par personne</h2>'+directory(people,profile,true)+'</section>':btn('Statistiques individuelles · Administration',login))
 }else if(page==='Administration'&&admin){
 const change=su=>pop('Changer le code',field('code','Nouveau code · 12 caractères minimum','','password',true),b=>mutate('password',{...b,super:su},'Code mis à jour'))
 html='<h2>'+(D.root?'Superadministration':'Administration')+'</h2><div class="row">'+btn('Programmer un satsang',()=>edit(),'primary')+btn('Changer le code du groupe',()=>change(false))+(D.root?btn('Changer le code global',()=>change(true)):'')+'</div><section><h2>Rencontres</h2>'+events.slice().reverse().map(card).join('')+'</section><section><h2>Contacts · '+people.length+'</h2>'+directory(people,profile,true)+'</section>'
 }else{
 html='<article><small>SCIENCE DE LA SPIRITUALITÉ</small><h1>'+ (g==='paris'?'Satsangs de Paris':esc(label))+'</h1><p>'+(g==='paris'?'Avec Betta Mouangue<br>':'')+'Sous la direction de Sant Rajinder Singh Ji Maharaj</p>'+btn('Voir les rencontres passées',()=>go('Satsangs précédents'))+'</article><section><div class="row"><h2>Prochains satsangs</h2>'+(admin?btn('+ Programmer',()=>edit(),'primary'):'')+'</div>'+(next.map(card).join('')||'<p>Les prochaines dates seront annoncées ici.</p>')+'</section><div class="row"><span>Vous animez un autre groupe francophone ?</span>'+btn('+ Créer un nouveau satsang',create)+'</div>'
 }
 main.innerHTML=html
 const m=$('[name=month]');if(m)m.onchange=()=>{month=m.value;render()}
}
async function load(){
 let d=await api('view')
 if(d.setup){main.innerHTML='<label>Initialisation privée<input type="file"></label>';$('input').onchange=async e=>{try{await api('init',JSON.parse(await e.target.files[0].text()));location.reload()}catch(err){notice(err.message)}};return}
 D=d;admin=D.admin;events=D.events.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));people=D.people.sort((a,b)=>(a.first+a.last).localeCompare(b.first+b.last,'fr'))
 if(!admin&&page==='Administration')page='Accueil'
 render()
}
load().catch(()=>{main.textContent='Connexion impossible. Actualisez la page.'})
setInterval(()=>{if(D&&!dialog.open&&!$('input:focus')&&(page==='Accueil'||admin))load().catch(()=>{})},30000)
window.onpageshow=e=>{if(e.persisted)location.reload()}
