import type { Psalm } from '../domain/uroboros/abilities'

import { korPsalms } from '../domain/uroboros/kor-psalms'

const acquiredPsalmIds = [
  'chispa-esperanza',
  'amanecer-esperanza',
]

export const wololoPsalms: Psalm[] =
  korPsalms.filter((psalm) =>
    acquiredPsalmIds.includes(psalm.id),
  )