import type { Psalm } from './abilities'

export const korPsalms: Psalm[] = [
  {
    id: 'chispa-esperanza',
    name: 'Chispa de la Esperanza',
    deity: 'Kor',
    manaCost: 2,

    description:
      'Salmo inicial de Kor. Combina el uso del Fervor, el daño de fuego y luz, la sanación y la consagración de armas.',

    miracles: [
      {
        id: 'fuego-corazon',
        name: 'Fuego de mi corazón',
        actionType: 'Pasiva',
        range: 'Personal',
        duration: 'Infinita',
        area: '-',
        description:
          'El Fervor tiene como límite tu Fe. Obtienes Fervor cuando tú o tus aliados recibís daño.',
      },
      {
        id: 'llamas-justicia',
        name: 'Llamas de justicia',
        actionType: 'Ataque a distancia',
        range: '21 m',
        duration: 'Instantáneo',
        area: '-',
        description:
          'Inflige daño de fuego o luz según los niveles de Fervor consumidos. Contra Tiranos mejora la categoría del dado.',
      },
      {
        id: 'sanacion-gentil',
        name: 'Sanación gentil',
        actionType: 'Acción estándar',
        range: '1,5 m por Fe',
        duration: 'Instantáneo',
        area: '-',
        description:
          'Otorga PV temporales a otro objetivo, según los niveles de Fervor consumidos.',
      },
      {
        id: 'rebelion',
        name: 'Rebelión',
        actionType: 'Pasiva',
        range: 'Personal',
        duration: 'Infinito',
        area: '-',
        description:
          'Al provocar daño de fuego o luz, también aplicas el perjuicio Tirano.',
      },
      {
        id: 'protesta',
        name: 'Protesta!',
        actionType: 'Acción estándar',
        range: '1,5 m por Fe',
        duration: 'Instantáneo',
        area: '-',
        description:
          'Disipa niveles de estados alterados en función de tu Fe y del Fervor consumido. También puede disipar Tirano.',
      },
      {
        id: 'consagrar-arma',
        name: 'Consagrar Arma',
        actionType: 'Acción de movimiento',
        range: 'Personal',
        duration: '1 minuto por Sabiduría',
        area: '-',
        description:
          'Tus armas equipadas obtienen daño adicional de fuego y luz en función de tu Fe.',
      },
    ],
  },

  {
    id: 'amanecer-esperanza',
    name: 'Amanecer de la Esperanza',
    deity: 'Kor',
    manaCost: 3,

    requirements: '10 XP / Fe 4',

    description:
      'Salmo centrado en proteger aliados, potenciar la sanación y utilizar el Fervor mediante sacrificios.',

    miracles: [
      {
        id: 'penitencia',
        name: 'Penitencia',
        actionType: 'Acción gratuita',
        range: 'Personal',
        duration: 'Instantáneo',
        area: '-',
        description:
          'Sacrifica 3 PV para obtener un nivel de Fervor. Puedes repetirlo hasta el límite indicado por tu Sabiduría.',
      },
      {
        id: 'calidez-gentil',
        name: 'Calidez gentil',
        actionType: 'Reacción',
        range: '9 m',
        duration: 'Instantáneo',
        area: '-',
        description:
          'Al sanar con milagros, puedes consumir Fervor adicional para convertir sanación temporal en PV reales.',
      },
      {
        id: 'paso-sacrificio',
        name: 'Paso de Sacrificio',
        actionType: 'Reacción / Acción gratuita',
        range: '1,5 m',
        duration: 'Instantáneo',
        area: '-',
        description:
          'Consume Fervor para intercambiar posiciones con un aliado cercano que recibe un ataque. Puede otorgar durabilidad temporal.',
      },
      {
        id: 'espadas-juicio',
        name: 'Espadas del juicio',
        actionType: 'Pasiva',
        range: 'Personal',
        duration: 'Infinito',
        area: '-',
        description:
          'Permite utilizar Sabiduría como atributo de impacto al llevar una espada equipada en cada mano.',
      },
      {
        id: 'aliento-esperanza',
        name: 'Aliento de la esperanza',
        actionType: 'Reacción / Acción de movimiento',
        range: 'Personal',
        duration: 'Instantáneo',
        area: '-',
        description:
          'Al sanar mediante milagros, también puedes otorgar la bendición Esperanza según tu Sabiduría.',
      },
      {
        id: 'paz-kor',
        name: 'Paz de Kor',
        actionType: 'Reacción',
        range: 'Campo de batalla',
        duration: 'Instantánea',
        area: 'Campo de batalla',
        description:
          'Una vez entre descansos, al terminar un combate puedes sanar a tus aliados según el Fervor restante.',
      },
    ],
  },
]