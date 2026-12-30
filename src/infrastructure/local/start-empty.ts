import { run } from './indexeddb'

// Decisión expresa de bienvenida, separada del lector y del alta de copias.
// Solo admite la misma instalación virgen que loadSession reconoce como new.
export function startEmpty() {
  return run<boolean>('uroboros-character', ['settings','characters'], 'readwrite', session => {
    const settings = session.store('settings')
    session.read(settings.get('firstInstall'), mark => {
      if (mark !== 'pending') return session.finish(false)
      session.read(settings.count(), keys => {
        if (keys !== 1) return session.finish(false)
        session.read(session.store('characters').count(), count => {
          if (count !== 0) return session.finish(false)
          settings.put('done', 'firstInstall')
          session.finish(true)
        })
      })
    })
  }, 'existing')
}
