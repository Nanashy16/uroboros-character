export interface MasteryDefinition {
  id: string
  name: string
  weaponType: string
  unlockObjective: string
  reward: string
}

export const masteryCatalog: MasteryDefinition[] = [
  {
    id: 'midiendo-distancias',

    name: 'Midiendo distancias',

    weaponType: 'Espada',

    unlockObjective:
      'Logra esquivar un ataque cuerpo a cuerpo y en tu siguiente turno, impactar al agresor.',

    reward:
      'Reacción: Al atacar, puedes aumentar tu esquiva +1 por cada punto de impacto que quieras reducir del ataque de cualquier espada equipada. Máximo igual a tu atributo de impacto.',
  },

  {
    id: 'paso-del-espadachin',

    name: 'Paso del espadachín',

    weaponType: 'Espada',

    unlockObjective:
      'Después de esquivar el ataque cuerpo a cuerpo de un enemigo, logra esquivar un ataque de oportunidad durante tu turno.',

    reward:
      'Reacción: Al esquivar un ataque cuerpo a cuerpo, puedes desplazarte una casilla sin disparar reacciones.',
  },

  {
    id: 'punto-debil',

    name: 'Punto débil',

    weaponType: 'Espada',

    unlockObjective:
      'En un solo combate, logra esquivar todos los ataques que te hagan, al menos 10 ataques.',

    reward:
      'Reacción: Al esquivar un ataque cuerpo a cuerpo, tu siguiente ataque contra ese objetivo obtiene +1 de penetración física por cada punto de esquiva que tengas en el momento de esquivar solo durante tu siguiente turno.',
  },

  {
    id: 'filo-templado-en-paciencia',

    name: 'Filo templado en paciencia',

    weaponType: 'Espada',

    unlockObjective:
      'No recibas daño de ataques en 3 combates seguidos, y habiendo sido objetivo de al menos 5 ataques en cada combate.',

    reward:
      'Reacción: Al esquivar un ataque cuerpo a cuerpo, aumenta la categoria de dado de daño de tu espada +1 contra ese objetivo (d6->d8, d8->d10...) solo durante tu siguiente turno.',
  },

  {
    id: 'maestro-de-la-espada',

    name: 'Maestro de la Espada',

    weaponType: 'Espada',

    unlockObjective:
      'Obtén las maestrías Midiendo distancias, Paso del espadachin, Punto débil y Filo templado en paciencia.',

    reward:
      'Reacción: Al esquivar, aumenta tu rango crítico +1 contra ese objetivo solo durante tu siguiente turno.',
  },
]

export function getMasteryById(
  id: string,
): MasteryDefinition | undefined {
  return masteryCatalog.find(
    (mastery) => mastery.id === id,
  )
}