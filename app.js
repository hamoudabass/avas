
const $=id=>document.getElementById(id),paths=[
'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
'M2 11l10-8 10 8M5 10v11h14V10M10 21v-7h4v7',
'M5 3h14v18H5zM9 7h6M9 12h6M9 17h3',
'M3 6h18v14H3zM3 10h18M7 15h3M6 6V3h11v3',
'M5 16H3V12Q3 9 6 9h12q3 0 3 3v4h-2M6 9V3h12v6M6 14h12v7H6z',
'M12 5v14M5 12h14','M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5l3 2',
'M12 3L2 21h20zM12 10v4M12 17v.2','M9 6l6 6-6 6','M5 5l14 14M19 5L5 19',
'M20 10q0 6-8 12Q4 16 4 10a8 8 0 1 1 16 0M9 10a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4','M5 12l4 4 10-10']
const icon=i=>'<svg class=icon viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width="1.85" stroke-linecap=round stroke-linejoin=round><path d="'+paths[i]+'"/></svg>',tile=(i,c)=>'<span class=tile style="color:'+c+';background:'+c+'16">'+icon(i)+'</span>'
const pages=['Vue d’ensemble','Foyers','Tournées','Caisse','Alertes'],colors=['#00886d','#d95546','#dc8a11','#768798','#576bc6'],labels=['Payé','Impayé','Partiel','Non visité','Dispensé'],why=['Absent','Refus de paiement','Paiement reporté','Service contesté','Déjà payé selon le foyer','Maison inoccupée'],agents=['Agent 01','Agent 02','Agent 03'],money=n=>n.toLocaleString('fr-FR')+' FDJ',esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),num=n=>String(n).padStart(2,'0'),sec=i=>'ABC'[Math.floor(i/16)],code=i=>'QA-'+sec(i)+'-'+num(i+1),agent=i=>agents[Math.floor(i/16)],opts=a=>a.map(x=>'<option>'+x+'</option>').join(''),now=()=>new Date().toLocaleString('fr-FR',{timeZone:'Africa/Djibouti'}),key='qa-eco-3'
function seed(){
let d={log:[],cash:[],flags:[]}
for(let i=0;i<48;i++){
let j=i%16;if(j>=12)continue
let a=j===4?200:[2,8,11].includes(j)?0:500
d.log.push({i,a,r:a?'':why[(i+Math.floor(i/16))%6],ref:a?'D-'+num(i+1):'',src:i>=32?'Papier':'Téléphone',date:'05/01/2027 · 09 h '+num(i)})
}
d.cash.push({k:0,a:4000,date:'05/01/2027',note:'Remise incomplète',expected:4200})
return d}
let d=seed(),page=0,zone='',filter='',search='',timer,local=true
try{d=JSON.parse(localStorage.getItem(key))||d}catch{local=false}
function save(){try{localStorage.setItem(key,JSON.stringify(d));local=true}catch{local=false}render()}
const ids=Array.from({length:48},(_,i)=>i),logs=i=>d.log.filter(x=>x.i===i),sum=a=>a.reduce((s,x)=>s+x.a,0),paid=i=>sum(logs(i)),due=i=>i%16===15?0:500-paid(i),status=i=>i%16===15?4:paid(i)===500?0:paid(i)?2:logs(i).length?1:3,reason=i=>logs(i).at(-1)?.r||['Soldé','À revoir','Solde à collecter','À visiter','Aucun paiement exigé'][status(i)],pill=i=>'<span class=pill style="background:'+colors[status(i)]+'17;color:'+(['#00634f','#aa372a','#955400','#485e72','#4254a2'][status(i)])+'">'+labels[status(i)]+'</span>',scope=()=>ids.filter(i=>!zone||sec(i)===zone),pick=()=>'<select aria-label="Secteur" onchange="zone=this.value;render();centerMap()">'+['','A','B','C'].map(z=>'<option value="'+z+'" '+(zone===z?'selected':'')+'>'+(z?'Secteur '+z:'Tous les secteurs')+'</option>').join('')+'</select>'
function centerMap(){if(!page)document.querySelector('.map').scrollLeft=zone==='C'?800:zone==='B'?220:0}
function go(p){page=p;filter=search=zone='';render();scrollTo(0,0)}
function pop(t,s){$('modal').innerHTML='<div class=row><h2>'+t+'</h2><button aria-label="Fermer" class=bare onclick="modal.close()">'+icon(9)+'</button></div>'+s;if(!$('modal').open)$('modal').showModal()}
function flash(t){clearTimeout(timer);$('toast').textContent=t;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,4000)}
function render(){
$('nav').innerHTML=pages.map((x,j)=>'<button class="'+(page===j?'active':'')+'" onclick="go('+j+')">'+icon(j===4?7:j)+x+'</button>').join('')
$('app').innerHTML=(!local?'<div class=notice>Stockage indisponible. Sauvegardez avant de quitter.</div>':'')+'<div class="row heading"><div><h1>'+['Quartier Ali','Registre des foyers','Tournées de collecte','Contrôle de caisse','Alertes et relances'][page]+'</h1><div class="line sub">'+icon(10)+(page?'Quartier Ali · ':'')+'Ali-Sabieh · À côté du collège d’Ali-Sabieh</div></div><div class=wrap><span class="line sub">'+icon(11)+'Janvier 2027</span><button class=primary onclick="choose()">'+icon(5)+'Enregistrer une visite</button></div></div>'+[home,registry,tours,cash,alerts][page]()
if(page===1)rows()
}
function stat(t,n,s,i,c){return '<div class="panel stat"><div class=row>'+t+tile(i,c)+'</div><strong>'+n+'</strong><small>'+s+'</small></div>'}
function home(){
let n=sum(d.log),l=ids.filter(i=>[1,2].includes(status(i))),v=ids.filter(i=>status(i)===3),e=balances().filter(x=>x.diff&&x.last),f=d.flags.filter(x=>!x.done)
return '<div class=cards>'+stat('Foyers recensés',48,'45 redevables · 3 dispensés',1,'#4269c5')+stat('Montant collecté',money(n).replace('FDJ','<span>FDJ</span>'),Math.round(n/225)+' % des 22 500 FDJ attendus',3,colors[0])+stat('Reste à collecter',money(22500-n).replace('FDJ','<span>FDJ</span>'),l.length+' à relancer · '+v.length+' à visiter',6,'#ce7a0d')+stat('Foyers à jour',ids.filter(i=>!due(i)&&paid(i)).length,'Sur 45 foyers redevables',12,colors[0])+'</div><div class=grid><section class=panel><div class="row pad"><h2>Carte des foyers</h2>'+pick()+'</div><div class=map>'+mapSVG()+'</div><div class="wrap legend">'+labels.map((t,j)=>'<span><i class=dot style="background:'+colors[j]+'"></i>'+t+'</span>').join('')+'</div></section><section class=panel><div class="row pad"><h2>Suivi de la collecte</h2></div>'+item(7,colors[1],e.length+' écart'+(e.length>1?'s':'')+' de caisse','Vérifier les remises','go(3)')+item(2,colors[4],f.length+' doublon'+(f.length>1?'s':'')+' à vérifier','Contrôler les saisies bloquées','go(4)')+item(6,colors[2],l.length+' foyers à relancer','Consulter les motifs','go(4)')+item(1,colors[3],v.length+' foyers non visités','Préparer les passages','go(1);filter=3;render()')+'<div class=pad><button class=full onclick="go(2)">'+icon(4)+'Feuilles de tournée</button></div></section></div>'+journal()
}
function item(i,c,t,s,fn){return '<button class=item onclick="'+fn+'">'+tile(i,c)+'<div>'+t+'<small>'+s+'</small></div>'+icon(8)+'</button>'}
function mapSVG(){
let h='<svg viewBox="0 0 800 420" xmlns="http://www.w3.org/2000/svg"><rect width="800" height="420" fill="#e9e6dc"/><g transform="rotate(-5 400 210)">'
for(let y=-2;y<10;y++)for(let x=-2;x<15;x++){
let a=x*61+(x>=4?23:0)+(x>=8?23:0)+10,b=y*60+74+(y>=2?17:0)
h+='<rect x="'+a+'" y="'+b+'" width="55" height="54" rx="3" fill="#dfdbcf"/><path fill="#cdc8ba" opacity=".65" d="M'+(a+4)+' '+(b+5)+'h29v18H'+(a+4)+'z m33 0h12v40h-12z m-32 24h25v15h-25z"/>'
if((x+3*y)%4===0)h+='<circle cx="'+a+'" cy="'+b+'" r="7" fill="#b7d4ae"/><circle cx="'+(a+10)+'" cy="'+(b-4)+'" r="5" fill="#a5c89c"/>'
}
let path='M-40 63H870M-40 199H870M-40 341H870M265 -80V480M532 -80V480M4 -50V470M794 -50V470'
h+='<path d="'+path+'" stroke="#fffefa" stroke-width="19"/><path d="M-40 199H870" stroke="#f0d29b" stroke-width="13"/><path d="M-40 199H870" stroke="white" stroke-dasharray="10 7" stroke-width="1.5"/><rect x="270" y="-60" width="249" height="112" fill="#c1dcd4"/><rect x="285" y="4" width="216" height="43" rx="6" fill="#fff"/><path d="M297 21l13-8 13 8zm2 2h4v10h-4zm9 0h4v10h-4zm9 0h4v10h-4zm-21 12h28" stroke="#336899" fill="#336899"/><text x="334" y="31" fill="#29577c" font-size="16" font-weight="700">Collège d’Ali-Sabieh</text>'
for(let k=0;k<3;k++)h+='<rect x="'+(82+k*267)+'" y="187" width="101" height="24" rx="6" fill="#fff"/><text x="'+(132+k*267)+'" y="204" font-size="14" text-anchor="middle" font-weight="650" fill="#53606d">Secteur '+'ABC'[k]+'</text>'
for(let i of scope()){
let x=37+i%4*61+267*Math.floor(i/16),y=100+60*(Math.floor(i/4)%4)+(i%16>=8?17:0)
h+='<g role="button" tabindex="0" aria-label="'+code(i)+' '+labels[status(i)]+'" onclick="detail('+i+')" onkeydown="if(event.key===\'Enter\')detail('+i+')" transform="translate('+x+' '+y+') rotate(5)"><circle cy="2" r="19" fill="#0002"/><circle r="18" fill="'+colors[status(i)]+'" stroke="white" stroke-width="2.5"/><text y="5" text-anchor="middle" font-weight="700" fill="white" font-size="14">'+num(i+1)+'</text></g>'}
return h+'</g><rect x="12" y="380" width="225" height="29" rx="6" fill="#fff"/><text x="23" y="399" font-size="14" fill="#4e6271">Plan fictif · Positions simulées</text></svg>'}
function table(head,body,cl=''){return '<div class=scroll><table class="'+cl+'"><thead><tr>'+head.split('|').map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>'}
const tr=(...a)=>'<tr>'+a.map(x=>'<td>'+x+'</td>').join('')+'</tr>'
function registry(){return '<section class=panel><div class="pad row"><input placeholder="Rechercher un n° de foyer" aria-label="Rechercher" value="'+esc(search)+'" oninput="search=this.value;rows()">'+pick()+'<select aria-label="Statut" onchange="filter=this.value;rows()"><option value="">Tous les statuts</option>'+labels.map((x,j)=>'<option value="'+j+'" '+(String(filter)===String(j)?'selected':'')+'>'+x+'</option>').join('')+'</select><small id=count></small></div><div id=list></div></section>'}
function rows(){
let a=scope().filter(i=>(filter===''||+filter===status(i))&&code(i).toLowerCase().includes(search.trim().toLowerCase()))
$('count').textContent=a.length+' foyer(s)'
$('list').innerHTML=table('Foyer|Collecteur|Statut|Motif ou suivi|Solde|Fiche',a.map(i=>tr('<b>'+code(i)+'</b>',agent(i),pill(i),reason(i),money(due(i)),'<button onclick="detail('+i+')">Ouvrir</button>')).join(''),'register')}
function choose(){pop('Enregistrer une visite','<form onsubmit="event.preventDefault();detail(+this.foyer.value)"><label>Foyer<select name=foyer>'+ids.map(i=>'<option value="'+i+'">'+code(i)+' · '+labels[status(i)]+'</option>').join('')+'</select></label><button class="primary full">Continuer</button></form>')}
function detail(i,p=false){
let a=logs(i)
pop('Foyer '+code(i),'<p class=row>'+pill(i)+'<b>Solde · '+money(due(i))+'</b></p><small>Secteur '+sec(i)+' · '+agent(i)+' · Janvier 2027<br>Repère fictif · rangée '+(Math.floor(i/4)%4+1)+', parcelle '+(1+i%4)+'</small><div class=box>'+reason(i)+' · Reçu au total '+money(paid(i))+'</div>'+
(i%16===15?'Aucun encaissement autorisé.':(!due(i)?'<button onclick="duplicate('+i+',\'Foyer déjà soldé\')">Signaler une deuxième saisie</button>':'<form onsubmit="event.preventDefault();record('+i+',this)"><label>Origine<select name=src><option>Téléphone</option><option '+(p?'selected':'')+'>Papier</option></select></label><label>Résultat de la visite<select name=result onchange="toggleFields(this.form)">'+opts(['Paiement',...why])+'</select></label><div id=pay><label>Montant encaissé (FDJ)<input required type=number name=amount min=1 max="'+due(i)+'" value="'+due(i)+'"></label><label>N° du reçu terrain, commun aux deux supports<input required name=ref maxlength=24 pattern="[a-zA-Z0-9][a-zA-Z0-9_\\-]{1,23}" placeholder="Ex. QA-2027-051"></label></div><small>Utilisez le même numéro en cas de retranscription.</small><p><button class="primary full">Enregistrer la visite</button></p></form>'))+
'<h3>Historique des visites</h3>'+([...a].reverse().map(x=>'<div class=box>'+esc(x.date)+' · '+x.src+'<br>'+(x.a?money(x.a)+' · '+esc(x.ref)+' <button onclick="receipt('+d.log.indexOf(x)+')">Reçu</button>':x.r)+'</div>').join('')||'<small>Aucune visite.</small>'))}
function toggleFields(f){let b=f.result.selectedIndex!==0;$('pay').hidden=b;f.amount.disabled=f.ref.disabled=b}
function duplicate(i,msg){if(!d.flags.some(x=>x.i===i&&x.msg===msg&&!x.done))d.flags.push({i,msg,date:now()});save();pop('Doublon possible','<p>'+esc(msg)+' · '+code(i)+'</p><p>Aucun montant ajouté. Vérifiez le reçu et le registre dans les alertes.</p><button onclick="modal.close();go(4)">Voir les alertes</button>')}
function record(i,f){
let a=f.result.selectedIndex?0:+f.amount.value,ref=a?f.ref.value.trim().toUpperCase():'',r=a?'':f.result.value
let prev=ref&&d.log.find(x=>x.ref===ref)
if(prev)return duplicate(i,'Reçu '+ref+' déjà saisi pour '+code(prev.i)+' ('+prev.src+')')
if(!due(i)||a>due(i))return duplicate(i,'Montant supérieur au solde')
let last=logs(i).at(-1)
if(!a&&last?.r===r&&last.date.slice(0,10)===now().slice(0,10))return duplicate(i,'Même visite et même motif aujourd’hui')
d.log.push({i,a,r,ref,src:f.src.value,date:now()});save();if(a)receipt(d.log.length-1);else{$('modal').close();flash('Motif enregistré · Foyer à relancer')}}
function printDoc(html){$('paper').innerHTML=html;window.print()}
function receipt(n){
let x=d.log[n],html='<h2>EcoCollect · Reçu '+esc(x.ref)+'</h2><p>Quartier Ali · Ali-Sabieh · Janvier 2027</p><p>'+code(x.i)+' · '+agent(x.i)+' · '+x.src+'<br>Saisie du '+esc(x.date)+'</p><h2>'+money(x.a)+'</h2><p>Simulation · Sans valeur comptable</p>'
$('paper').innerHTML=html;pop('Justificatif','<div class=box>'+html+'</div><button class=primary onclick="modal.close();window.print()">'+icon(4)+'Imprimer</button>')}
function tours(){return '<section class=panel><div class=pad><h2>Feuilles de tournée</h2><p class=box>Imprimez une feuille par secteur. Notez le n° du reçu terrain identique sur papier et téléphone. À la caisse, ouvrez la ligne du foyer pour reporter la visite, puis vérifiez la remise.</p></div>'+agents.map((a,k)=>item(4,colors[0],a+' · Secteur '+'ABC'[k],ids.filter(i=>Math.floor(i/16)===k&&due(i)).length+' foyers avec solde · Imprimer la feuille','sheet('+k+')')).join('')+'</section><br><section class=panel><div class="row pad"><h2>Reporter les feuilles papier</h2>'+pick()+'</div>'+table('Foyer|Solde|Situation|Saisie',scope().map(i=>tr(code(i),money(due(i)),pill(i),'<button onclick="detail('+i+',true)">Reporter</button>')).join(''),'register')+'</section>'}
function sheet(k){printDoc('<h2>EcoCollect · Feuille QA-0127-'+'ABC'[k]+'</h2><p>Quartier Ali · Collège d’Ali-Sabieh · Janvier 2027 · Simulation</p><p>'+agents[k]+' · Secteur '+'ABC'[k]+' · Date ____________ · Feuille n° _______</p><p>Renseigner le montant reçu ce jour ou le motif. Utiliser un reçu unique par paiement. Un tiret indique qu’aucun paiement ne doit être demandé.</p>'+table('Foyer|Solde FDJ|Reçu n°|Versé FDJ|Motif / passage|Visa',ids.filter(i=>Math.floor(i/16)===k).map(i=>tr(code(i),due(i),due(i)?'':'—','','','')).join(''))+'<p>Motifs possibles · Absent / Refus / Report / Service contesté / Déjà payé / Inoccupé</p><p>Total déclaré __________ FDJ &nbsp; Remis __________ FDJ &nbsp; Écart __________ FDJ</p><p>Signature du collecteur __________________ Visa de caisse __________________</p>')}
function balances(){return agents.map((a,k)=>{let total=sum(d.log.filter(x=>agent(x.i)===a)),c=d.cash.filter(x=>x.k===k),last=c.at(-1);return {total,last,given:sum(c),diff:total-sum(c)}})}
function cash(){return '<section class=panel><div class=pad><h2>Remises par collecteur</h2><p class=box>Comptez les espèces et comparez-les au montant enregistré. Une remise complémentaire permet de régulariser un manque.</p></div>'+table('Collecteur|Enregistré|Remis|Reste à remettre|Contrôle',balances().map((x,k)=>tr(agents[k],money(x.total),money(x.given),'<b class="'+(x.diff&&x.last?'warn':'')+'">'+money(x.diff)+'</b>',x.diff>0?'<button onclick="give('+k+')">Saisir la remise</button>':x.diff?'Excédent à vérifier':'Conforme')).join(''),'register')+'</section><br><section class=panel><h2 class=pad>Journal des remises</h2>'+table('Date|Agent|Attendu|Remise|Écart restant|Observation',[...d.cash].reverse().map(x=>tr(esc(x.date),agents[x.k],money(x.expected),money(x.a),money(x.expected-x.a),esc(x.note))).join(''))+'</section><br>'+journal()}
function give(k){pop('Remise · '+agents[k],'<p>Attendu en caisse · '+money(balances()[k].diff)+'</p><form onsubmit="event.preventDefault();receive('+k+',this)"><label>Espèces reçues (FDJ)<input name=amount type=number min=0 required max=100000></label><label>Observation obligatoire en cas d’écart<input name=note maxlength=120></label><p id=error class=warn></p><button class=primary>Valider la remise</button></form>')}
function receive(k,f){let expected=balances()[k].diff,a=+f.amount.value,note=f.note.value.trim();if(expected!==a&&!note){$('error').textContent='Indiquez la raison de l’écart.';return}d.cash.push({k,expected,a,note,date:now()});$('modal').close();save();flash(expected===a?'Remise conforme':'Écart signalé')}
function journal(){return '<section class=panel><div class="row pad"><h2>'+(page?'Journal des visites':'Dernières visites')+'</h2><button onclick="csv()">Exporter en CSV</button></div>'+table('Saisie|Foyer|Agent|Origine|Résultat|Reçu',[...d.log].reverse().slice(0,page?Infinity:5).map(x=>tr(esc(x.date),code(x.i),agent(x.i),x.src,x.a?money(x.a):x.r,x.ref?'<button onclick="receipt('+d.log.indexOf(x)+')">'+esc(x.ref)+'</button>':'—')).join(''))+'</section>'}
function alerts(){return '<section class=panel><h2 class=pad>Contrôles de caisse</h2>'+(balances().map((x,k)=>x.diff&&x.last?item(7,colors[1],agents[k]+' · '+money(Math.abs(x.diff)),x.diff>0?'Montant à rapprocher':'Excédent','go(3)'):'').join('')||'<p class=pad>Aucun écart après remise.</p>')+'<h2 class=pad>Doublons possibles</h2>'+(d.flags.map((x,j)=>'<div class="row pad"><div>'+code(x.i)+' · '+esc(x.msg)+'<br><small>'+esc(x.date)+' · '+(x.done?'Vérifié · '+esc(x.done):'Saisie bloquée')+'</small></div><button onclick="detail('+x.i+')">Fiche</button>'+(x.done?'':'<button onclick="resolveFlag('+j+')">Clôturer</button>')+'</div>').join('')||'<p class=pad>Aucune saisie en double signalée.</p>')+'</section><br><section class=panel><div class="row pad"><h2>Foyers à relancer</h2>'+pick()+'</div>'+scope().filter(i=>due(i)&&logs(i).length).map(i=>item(6,colors[status(i)],code(i)+' · '+money(due(i)),reason(i)+' · '+agent(i),'detail('+i+')')).join('')+'</section>'}
function resolveFlag(j){pop('Vérification du doublon','<form onsubmit="event.preventDefault();d.flags['+j+'].done=this.note.value;modal.close();save()"><label>Résultat du contrôle<input name=note required maxlength=120 pattern=".*[^ ].*"></label><button class=primary>Clôturer</button></form>')}
function download(name,data,type){let el=document.createElement('a');el.href=URL.createObjectURL(new Blob([data],{type}));el.download=name;el.click();setTimeout(()=>URL.revokeObjectURL(el.href),5000)}
function csv(){download('Visites-QA.csv','\ufeffFoyer;Agent;Date de saisie;Support;Montant FDJ;Motif;Reçu\n'+d.log.map(x=>[code(x.i),agent(x.i),x.date,x.src,x.a,x.r,x.ref].join(';')).join('\n'),'text/csv')}
function backup(){download('EcoCollect-QA.json',JSON.stringify({demo:'QA01',...d}),'application/json')}
$('restore').onchange=async function(){let file=this.files[0];this.value='';if(!file)return;try{
let b=JSON.parse(await file.text()),str=x=>typeof x==='string',amt=x=>Number.isInteger(x)&&x>=0&&x<=100000,refs=new Set(),tot=ids.map(()=>0)
if(b.demo!=='QA01'||![b.log,b.flags,b.cash].every(Array.isArray))throw 1
for(let x of b.log){if(!ids.includes(x.i)||x.i%16===15||!amt(x.a)||!str(x.date)||!['Papier','Téléphone'].includes(x.src)||!str(x.ref)||(x.a?(!/^[A-Z0-9][A-Z0-9_-]{1,23}$/.test(x.ref)||refs.has(x.ref)||x.r!==''):(!why.includes(x.r)||x.ref!==''))||(tot[x.i]+=x.a)>500)throw 1;refs.add(x.ref)}
for(let x of b.cash)if(![0,1,2].includes(x.k)||!amt(x.a)||!amt(x.expected)||!str(x.note)||!str(x.date))throw 1
for(let x of b.flags)if(!ids.includes(x.i)||!str(x.date)||!str(x.msg)||(x.done&&!str(x.done)))throw 1
if(confirm('Remplacer toute la simulation locale par cette sauvegarde ?')){d=b;save();flash('Sauvegarde restaurée')}
}catch{flash('Sauvegarde invalide. Données conservées.')}}
function resetDemo(){if(confirm('Effacer vos essais et rétablir les 48 foyers fictifs ?')){d=seed();go(0);save()}}
render()
