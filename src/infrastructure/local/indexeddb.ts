import type { RepositoryError } from '../../application/persistence/repository-errors'

const storage = (cause: unknown): RepositoryError => ({ code: 'STORAGE_ERROR', cause })

export class OpeningError extends Error {
  declare reason: 'missing' | 'legacy' | 'blocked' | 'timeout'
  constructor(reason: OpeningError['reason'], message: string) {
    super(message)
    this.reason = reason
  }
}

export function compatibleSchema(characters: IDBObjectStore, settings: IDBObjectStore): boolean {
  return characters.transaction.db.objectStoreNames.length === 2 &&
    characters.keyPath === 'character.id' && settings.keyPath === null &&
    !characters.autoIncrement && !settings.autoIncrement &&
    characters.indexNames.length === 0 && settings.indexNames.length === 0
}

function open(name: string, installing: boolean | 'existing'): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 3)
    let abandoned = false
    let refused: OpeningError | undefined
    const timeout = setTimeout(() => abandon(new OpeningError('timeout', 'Tiempo de apertura agotado')), 10000)
    function abandon(cause: unknown) {
      abandoned = true
      clearTimeout(timeout)
      reject(cause)
    }
    request.onblocked = () => abandon(new OpeningError('blocked', 'Actualización bloqueada por otra conexión'))
    request.onupgradeneeded = event => {
      const tx = request.transaction!
      // Una comprobación de papelera no debe inicializar ni actualizar la base.
      if (abandoned) return tx.abort()
      if (installing === 'existing') {
        refused = new OpeningError(event.oldVersion === 0 ? 'missing' : 'legacy', 'Se requiere apertura normal')
        return tx.abort()
      }
      const db = request.result
      if (event.oldVersion === 0) {
        db.createObjectStore('characters', { keyPath: 'character.id' })
        const settings = db.createObjectStore('settings')
        if (installing) settings.add('pending', 'firstInstall')
      }
      // V3 impide reabrir con clientes V1 y V2. Los datos no se reescriben.
      try {
        const characters = tx.objectStore('characters')
        const settings = tx.objectStore('settings')
        if (!compatibleSchema(characters, settings))
          throw new Error('Esquema físico incompatible')
      } catch (cause) {
        tx.abort()
        abandon(cause)
      }
    }
    request.onerror = () => abandon(refused ?? request.error)
    request.onsuccess = () => {
      clearTimeout(timeout)
      const db = request.result
      if (abandoned) return db.close()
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
  start: (session: Session<T>) => void, installing: boolean | 'existing' = false,
  signal?: AbortSignal): Promise<T> {
  signal?.throwIfAborted()
  const db = await open(name, installing)
  let cancel: (() => void) | undefined
  let closing = false
  function close() {
    if (!closing) db.close()
    closing = true
  }
  try {
    signal?.throwIfAborted()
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
        // No depender de que el evento conserve su acción predeterminada.
        if (event.cancelable) {
          event.preventDefault()
          try { tx.abort() } catch { /* ya abortada */ }
        }
      }
      function fail(error: RepositoryError) {
        failure ??= error
        tx.abort()
      }
      function guard(action: () => void) {
        try { action() }
        catch (cause) { fail(storage(cause)) }
      }
      if (signal) {
        cancel = () => {
          // close impide reutilizar la conexión mientras termina el aborto.
          try { tx.abort() } catch { /* ya finalizada o en confirmación */ }
          close()
        }
        signal.addEventListener('abort', cancel, { once: true })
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
  } finally {
    if (cancel) signal?.removeEventListener('abort', cancel)
    close()
  }
}
