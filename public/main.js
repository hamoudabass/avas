import {firebaseConfig} from './config.js'
import {coordinates,highlight,initMap} from './map.js'
import {drawQR} from './qr.js'
const $=id=>document.getElementById(id)
const show=(id,on=true)=>$(id).hidden=!on
const set=(id,t)=>$(id).textContent=t
const today=new Date(Date.now()+10800000).toISOString().slice(0,10)
const money=n=>n.toLocaleString('fr-FR')+' FDJ'
let existingNames=[]
let cloud,user,building,house,stream,records=[],seq=0,timer,busy=false
function warn(message){
  clearTimeout(timer)
  set('error',message)
  show('error')
  timer=setTimeout(()=>show('error',false),7000)
}
function action(fn){
  return async e=>{
    e?.preventDefault?.()
    if(busy)return
    show('error',false)
    busy=true
    try{await fn(e)}
    catch(err){
      warn(err.code?.startsWith?.('auth/')?'Connexion refusée. Vérifiez vos identifiants et votre réseau.':
        err.code||err instanceof TypeError?'Service indisponible ou accès refusé. Vérifiez le journal avant toute nouvelle saisie.':err.message)
    }finally{busy=false}
  }
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>warn('Cache hors connexion indisponible.'))
$('photo').onerror=()=>show('photo',false)
if($('photo').complete&&!$('photo').naturalWidth)show('photo',false)
const selectBuilding=action(async id=>{
  if(user?.role!=='agent')return
  clearHouse()
  const people=await cloud.residents(id)
  existingNames=people.map(h=>h.name.trim().toLowerCase())
  building=id
  set('ref','Bâtiment '+id)
  $('choices').replaceChildren()
  function option(label,item){
    const btn=document.createElement('button')
    btn.textContent=label
    btn.className='light'
    btn.onclick=()=>choose(item)
    $('choices').append(btn)
  }
  people.forEach(h=>option(h.name+' · '+h.id.slice(-4),h))
  if(people.length<20)option('+ Nouveau foyer',null)
  else warn('Liste limitée à 20 foyers. Utilisez le QR.')
  show('house')
  if(!people.length)choose(null)
  $('house').scrollIntoView({block:'center'})
})
const mapReady=initMap(id=>{if(!busy){highlight(id);selectBuilding(id)}},warn).catch(()=>warn('Plan indisponible. Rechargez la page.'))
function clearHouse(){
  show('house',false);show('payment',false);show('receipt',false)
  $('payment').reset()
  house=building=null
}
function choose(item){
  house=item
  $('person').value=item?.name||''
  $('person').readOnly=!!item
  $('month').value=today.slice(0,7)
  $('amount').value=''
  show('payment')
}
$('start').onclick=$('account').onclick=()=>{
  if(user){stop();location.reload();return}
  show('home',false);show('plan',false);show('login')
  $('enter').disabled=!firebaseConfig
  set('setup',firebaseConfig?'Utilisez votre compte professionnel.':'Firebase en attente de configuration. Aucun encaissement possible.')
  scrollTo(0,0)
}
$('auth').onsubmit=action(async()=>{
  if(!firebaseConfig)return
  try{
    cloud=await import('./cloud.js')
    user=await cloud.login($('email').value.trim(),$('password').value)
  }finally{$('password').value=''}
  set('account','Déconnexion')
  show('login',false)
  if(user.role==='admin'){
    show('admin')
    $('from').value=$('to').value=today
    await refresh()
  }else{
    set('who','Collecteur · '+user.name)
    show('agent');show('plan');$('reset').click()
  }
})
$('payment').onsubmit=action(async()=>{
  const name=$('person').value.trim(),month=$('month').value,amount=$('amount').valueAsNumber
  if(!name||!building||!Number.isInteger(amount))throw Error('Vérifiez la saisie.')
  if(!house&&existingNames.includes(name.toLowerCase()))throw Error('Ce nom existe déjà dans ce bâtiment. Vérifiez la fiche existante.')
  if(!navigator.onLine)throw Error('Connexion requise pour encaisser.')
  if(!confirm([house?'Foyer existant':'Créer un foyer',building,name,month,money(amount),'Confirmer le paiement ?'].join(' · ')))return
  const id=await cloud.pay({id:house?.id,building,name,month,amount})
  set('details',[name+' · '+building,month+' · '+money(amount),'Agent : '+user.name,'Référence : '+id+'_'+month].join('\n'))
  set('identifier',id)
  drawQR($('qr'),id)
  clearHouse()
  show('receipt')
  $('receipt').scrollIntoView({block:'center'})
})
$('print').onclick=$('summary').onclick=()=>window.print()
$('next').onclick=()=>{clearHouse();$('code').value='';$('agent').scrollIntoView()}
function stop(){
  seq++
  stream?.getTracks().forEach(t=>t.stop())
  stream=null;show('video',false);set('scan','Scanner le QR')
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
$('lookup').onsubmit=action(async()=>{
  stop()
  const code=$('code').value.trim().toUpperCase()
  if(!/^[0-9A-F]{16}$/.test(code))throw Error('Entrez les 16 caractères du foyer.')
  clearHouse()
  const item=await cloud.findHome(code)
  await mapReady
  building=item.building
  highlight(building,true)
  set('ref','Bâtiment '+building)
  $('choices').replaceChildren()
  choose(item);show('house');$('house').scrollIntoView({block:'center'})
})
$('scan').onclick=async()=>{
  if(stream)return stop()
  const token=++seq
  try{
    const detector=new BarcodeDetector({formats:['qr_code']})
    const camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}})
    if(token!==seq){camera.getTracks().forEach(t=>t.stop());return}
    stream=camera
    $('video').srcObject=stream;show('video');set('scan','Arrêter')
    await $('video').play()
    while(token===seq){
      const [hit]=await detector.detect($('video'))
      if(hit&&token===seq){
        stop();$('code').value=hit.rawValue;$('lookup').requestSubmit();return
      }
      await new Promise(r=>setTimeout(r,300))
    }
  }catch{stop();warn('Caméra ou lecteur QR indisponible. Saisissez le code imprimé.')}
}
async function refresh(){
  show('results',false)
  const start=new Date($('from').value+'T00:00:00+03:00')
  const end=new Date(Date.parse($('to').value+'T00:00:00+03:00')+86400000)
  if(!(start<end))throw Error('Vérifiez les dates.')
  await mapReady
  records=await cloud.report(start,end)
  if(start.getTime()!==Date.parse($('from').value+'T00:00:00+03:00')||end.getTime()!==Date.parse($('to').value+'T00:00:00+03:00')+86400000)return
  const options=new Map(records.map(r=>[r.agent,r.agentName]))
  $('filter').replaceChildren(new Option('Tous les agents',''),...[...options].map(([k,v])=>new Option(v,k)))
  render()
  show('results')
}
$('report').onsubmit=action(refresh)
$('report').oninput=()=>show('results',false)
$('filter').onchange=render
function render(){
  const rows=records.filter(r=>!$('filter').value||r.agent===$('filter').value)
  const total=rows.reduce((s,r)=>s+r.amount,0)
  $('totals').replaceChildren(...[new Set(rows.map(r=>r.home)).size+(new Set(rows.map(r=>r.home)).size===1?' foyer payeur':' foyers payeurs'),rows.length+(rows.length===1?' paiement':' paiements'),money(total)+' encaissés'].map(t=>{
    const a=document.createElement('article');a.textContent=t;return a
  }))
  set('printAgent','Sélection · '+$('filter').selectedOptions[0].textContent)
  $('cash').value=''
  set('gap','Caisse à vérifier')
  $('cash').oninput=()=>set('gap',$('cash').value&&$('cash').validity.valid?'Écart de caisse → '+money($('cash').valueAsNumber-total):'Caisse à vérifier')
  $('rows').replaceChildren()
  for(const r of rows){
    const row=$('rows').insertRow()
    for(const v of [r.created.toDate().toLocaleString('fr-FR',{timeZone:'Africa/Djibouti'}),r.agentName,r.building+' · '+coordinates(r.building).join(', '),r.home,r.month,money(r.amount)])row.insertCell().textContent=v
  }
}
