import { firebaseConfig } from './config.js'
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'
import {
  initializeAuth,
  inMemoryPersistence,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'
const auth = initializeAuth(initializeApp(firebaseConfig), {
  persistence: inMemoryPersistence,
})
auth.languageCode = 'fr'
export const reset = (email) => sendPasswordResetEmail(auth, email)
export const logout = () => signOut(auth)
export async function login(email, password) {
  await signInWithEmailAndPassword(auth, email, password)
  return request({ op: 'read' })
}
export async function request(action) {
  const token = await auth.currentUser.getIdToken()
  const r = await fetch('/api/avas', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
    },
    body: JSON.stringify(action),
  })
  if (!r.headers.get('Content-Type')?.includes('application/json'))
    throw Error('Service AVAS non déployé sur cet hébergement.')
  const body = await r.json()
  if (!r.ok) throw Error(body.error || 'Service indisponible.')
  return body
}
