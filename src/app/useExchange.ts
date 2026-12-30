import { useState } from 'react'
import type { createSession } from '../application/session'
import type { CreationGuard } from '../application/trash-coordinator'
import { createDownloads } from '../infrastructure/browser/files'
import { createIndexedDbCharacterRepository, localExport, localImport } from '../infrastructure/local/character-repository'

// La guardia del selector consulta el asistente y el borrador en vivo.
// El exportador, en cambio, captura una generación y se renueva en cada petición.
export function useExchange(session: ReturnType<typeof createSession>, guard: CreationGuard) {
  const [services] = useState(() => {
    const port = localExport()
    const repository = createIndexedDbCharacterRepository()
    return {
      importer: session.importer(localImport(), guard),
      downloads: createDownloads((intent, signal) => session.exporter(port, guard)(intent, signal)),
      list: () => repository.list('active'),
    }
  })
  return services
}

export type Exchange = ReturnType<typeof useExchange>
export type Preview = Awaited<ReturnType<Exchange['importer']['preview']>>
export type DocumentInfo = Awaited<ReturnType<Exchange['importer']['open']>>
export type Prepared = Awaited<ReturnType<Exchange['downloads']['replace']>>
export type Observation = Awaited<ReturnType<Exchange['importer']['check']>>
export const date = (value: string) => new Date(value).toLocaleString('es-ES')
