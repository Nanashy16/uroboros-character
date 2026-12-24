import type { RepositoryError } from '../../application/persistence/repository-errors'

const storage = (cause: unknown): RepositoryError => ({ code: 'STORAGE_ERROR', cause })

function open(name: string): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1)
    let blocked = false
    request.onblocked = () => {
      blocked = true
      reject(new Error('Actualización bloqueada por otra conexión'))
    }
    request.onupgradeneeded = () => {
      if (blocked) return request.transaction?.abort()
      request.result.createObjectStore('characters', { keyPath: 'character.id' })
      request.result.createObjectStore('settings')
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      if (blocked) return db.close()
      db.onversionchange = () => db.close()
      resolve(db)
    }
  }).catch(cause => { throw storage(cause) })
}

export interface Session<T> {
  store: (name: string) => IDBObjectStore
  read: <R>(request: IDBRequest<R>, next: (value: R) => void) => void
  finish: (value: T) => void
  fail: (error: RepositoryError) => void
}

// Una conexión por operación. Las solicitudes encadenadas se programan
// dentro del evento de IndexedDB para mantener activa la transacción.
export async function run<T>(name: string, stores: string[], mode: IDBTransactionMode,
  start: (session: Session<T>) => void): Promise<T> {
  const db = await open(name)
  try {
    return await new Promise<T>((resolve, reject) => {
      let tx: IDBTransaction
      try { tx = db.transaction(stores, mode) }
      catch (cause) { reject(storage(cause)); return }
      let result: T
      let failure: RepositoryError | undefined
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(failure ?? storage(tx.error))
      tx.onerror = event => {
        failure ??= storage((event.target as IDBRequest).error)
      }
      function fail(error: RepositoryError) {
        failure ??= error
        tx.abort()
      }
      function guard(action: () => void) {
        try { action() }
        catch (cause) { fail(storage(cause)) }
      }
      guard(() => start({
        store: key => tx.objectStore(key),
        read(request, next) {
          request.onsuccess = () => guard(() => next(request.result))
        },
        finish(value) { result = value },
        fail,
      }))
    })
  } finally { db.close() }
}
