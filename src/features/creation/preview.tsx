import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { openDraft } from '../../application/creation/temporary'
import { CharacterCreation } from './CharacterCreation'
import '../../styles/index.css'
import './creation.css'

if (import.meta.env.DEV) {
  const access = () => window.sessionStorage
  const root = createRoot(document.getElementById('root')!)
  let mount = 0
  function open() {
    const storage = openDraft(access)
    root.render(<StrictMode><CharacterCreation key={++mount} storage={storage} reopen={open} /></StrictMode>)
  }
  open()
}
