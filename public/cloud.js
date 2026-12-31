import {firebaseConfig} from './config.js'
import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'
import {initializeAuth,inMemoryPersistence,signInWithEmailAndPassword,signOut} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'
import {getFirestore,collection,doc,getDocFromServer,getDocsFromServer,query,limit,where,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js'

const app=initializeApp(firebaseConfig)
const auth=initializeAuth(app,{persistence:inMemoryPersistence})
const db=getFirestore(app)
let agent
export async function login(email,password){
  const {user}=await signInWithEmailAndPassword(auth,email,password)
  const p=(await getDocFromServer(doc(db,'users',user.uid))).data()
  if(!p?.active||!['agent','admin'].includes(p.role)||!p.name){
    await signOut(auth)
    throw Error('Profil AVAS inactif ou incomplet.')
  }
  agent={...p,uid:user.uid}
  return agent
}
const unpack=s=>({...s.data(),id:s.id})
export async function residents(building){
  return (await getDocsFromServer(query(collection(db,'homes'),where('building','==',building),limit(20)))).docs.map(unpack)
}
export async function findHome(id){
  const s=await getDocFromServer(doc(db,'homes',id))
  if(!s.exists())throw Error('Foyer introuvable.')
  return unpack(s)
}
export async function pay({id,building,name,month,amount}){
  const home=id||Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase()
  const h=doc(db,'homes',home),p=doc(db,'payments',home+'_'+month)
  const fields={agent:agent.uid,created:serverTimestamp()}
  await runTransaction(db,async tx=>{
    const existing=await tx.get(h)
    if(existing.exists()!==Boolean(id)|| (id&&existing.data().building!==building))throw Error('Foyer à vérifier.')
    if((await tx.get(p)).exists())throw Error('Cotisation déjà enregistrée pour ce mois.')
    if(!id)tx.set(h,{...fields,name,building,firstMonth:month})
    tx.set(p,{...fields,home,building,month,amount,agentName:agent.name})
  })
  return home
}
export async function report(start,end){
  const q=query(collection(db,'payments'),where('created','>=',start),where('created','<',end))
  return (await getDocsFromServer(q)).docs.map(unpack)
}
