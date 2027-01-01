// File temporaire par agent. Un versement en attente n'est jamais un reçu.
function queue(mode, callback) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('avas-pending-v2', 1)
    request.onupgradeneeded = () =>
      request.result.createObjectStore('pending', { keyPath: 'request' })
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result,
        tx = db.transaction('pending', mode)
      const operation = callback(tx.objectStore('pending'))
      tx.oncomplete = () => {
        resolve(operation.result)
        db.close()
      }
      tx.onabort = () => reject(tx.error)
    }
  })
}
export const save = (row) => queue('readwrite', (s) => s.put(row))
export const remove = (id) => queue('readwrite', (s) => s.delete(id))
export const list = async (uid) =>
  (await queue('readonly', (s) => s.getAll()))
    .filter((x) => x.uid === uid)
    .sort((a, b) => a.at - b.at)
