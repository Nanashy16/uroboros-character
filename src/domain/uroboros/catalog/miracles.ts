// =====================================
// UROBOROS - CATÁLOGO DE MILAGROS
// Paso 11.5
// =====================================

import type {
  Miracle,
  Psalm,
} from '../abilities'

import {
  wololoPsalms,
} from '../../../fixtures/wololo-psalms'

// =====================================
// CATÁLOGO PROVISIONAL
// =====================================

// Utilizamos los datos existentes.
// En el siguiente paso trasladaremos
// las definiciones al dominio central.

export const psalmsCatalog: Psalm[] =
  wololoPsalms

export const miraclesCatalog: Miracle[] =
  psalmsCatalog.flatMap(
    (psalm) => psalm.miracles
  )

// =====================================
// CONSULTAR SALMOS
// =====================================

export function getPsalmById(
  id: string,
): Psalm | undefined {

  return psalmsCatalog.find(
    (psalm) => psalm.id === id
  )

}

// =====================================
// CONSULTAR MILAGROS
// =====================================

export function getMiracleById(
  id: string,
): Miracle | undefined {

  return miraclesCatalog.find(
    (miracle) => miracle.id === id
  )

}

// =====================================
// MILAGROS DE UN SALMO
// =====================================

export function getMiraclesByPsalmId(
  psalmId: string,
): Miracle[] {

  const psalm = getPsalmById(psalmId)

  return psalm?.miracles ?? []

}

// =====================================
// SALMOS DE UNA DEIDAD
// =====================================

export function getPsalmsByDeity(
  deity: string,
): Psalm[] {

  return psalmsCatalog.filter(
    (psalm) =>
      psalm.deity.toLowerCase() ===
      deity.toLowerCase()
  )

}

// =====================================
// MILAGROS DE UNA DEIDAD
// =====================================

export function getMiraclesByDeity(
  deity: string,
): Miracle[] {

  return getPsalmsByDeity(deity)
    .flatMap(
      (psalm) => psalm.miracles
    )

}