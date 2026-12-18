// Catálogo central de talentos de Uroboros
//
// Fuente provisional:
// Wololo Acto 2.xlsx - Datos_Talentos
//
// Pendiente de validación con las tablas de VLATEST.

export interface TalentDefinition {
  id: string
  name: string
  attribute: string
  archetype: string
  requirements: string
  description: string
}

export const talentsCatalog: TalentDefinition[] = [

  // =====================================
  // DESTREZA - EJECUTOR
  // =====================================

  {
    id: 'latido-de-emocion',

    name: 'Latido de emoción',

    attribute: 'Destreza',

    archetype: 'Ejecutor',

    requirements: 'Destreza 3, Reflejos 4',

    description:
      'Reacción: Al esquivar un ataque obtén un nivel de la bendición Calma.\n' +
      'Reacción: Al impactar un ataque obtén un nivel de la bendición Adrenalina.',
  },

  {
    id: 'ritmo-del-combate',

    name: 'Ritmo del combate',

    attribute: 'Destreza',

    archetype: 'Ejecutor',

    requirements: 'Destreza 3, Reflejos 5',

    description:
      'Reacción: Al comenzar tu turno puedes transformar Calma en niveles adicionales de Adrenalina.\n' +
      'Reacción: Al finalizar tu turno puedes transformar Adrenalina en niveles adicionales de Calma.',
  },

  // =====================================
  // SABIDURÍA - GENERAL
  // =====================================

  {
    id: 'devocion-a-deidad',

    name: 'Devoción a [deidad]',

    attribute: 'Sabiduría',

    archetype: 'Sabiduría General',

    requirements: 'Sabiduría 2, Fe 2',

    description:
      'Pasiva: Escoge una deidad. Puedes lanzar milagros de esa deidad. ' +
      'Adquiere un Salmo de forma gratuita. ' +
      'Solo puedes ser devoto de una única deidad.',
  },

]

// =====================================
// FUNCIONES DEL CATÁLOGO
// =====================================

// Recuperar un talento por su identificador

export function getTalentById(
  id: string,
): TalentDefinition | undefined {

  return talentsCatalog.find(
    (talent) => talent.id === id,
  )

}

// Recuperar talentos de un atributo

export function getTalentsByAttribute(
  attribute: string,
): TalentDefinition[] {

  return talentsCatalog.filter(
    (talent) => talent.attribute === attribute,
  )

}

// Recuperar talentos de un arquetipo

export function getTalentsByArchetype(
  archetype: string,
): TalentDefinition[] {

  return talentsCatalog.filter(
    (talent) => talent.archetype === archetype,
  )

}