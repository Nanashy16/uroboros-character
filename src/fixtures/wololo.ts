import type { Character } from '../domain/uroboros/character'

import { wololoRuleModifiers } from './wololo-modifiers.ts'

export const wololo: Character = {
  id: 'wololo',
  ruleModifiers: wololoRuleModifiers,

  identity: {
    name: 'Wololo',
    race: 'Huma',
    ethics: 'Bueno',
    mentality: 'Legal',
    style: 'Habilidades',
    biography:
      'Wololo nació en una familia noble de Zeruel Vivántia. Desde niño mostró una curiosidad inusual por los relatos antiguos. Su talento fue reconocido por un monasterio erudito, donde recibió una educación rigurosa en su fe y devoción a Kor.',
  },

  racialTraits: [
    {
      id: 'adaptabilidad',
      name: 'Adaptabilidad',
      description:
        'Pasiva: Incrementa el límite de XP de Estilo, Ética y Personalidad +5 cada uno, y olvidar talentos de cualquier tipo solo cuesta 5XP.',
    },
    {
      id: 'mejor-amigo',
      name: 'Mejor Amigo',
      description:
        'Fuera de combate: Escoge un personaje y aplícale Mejor amigo. Reacción: Una vez entre descansos, al tirar una habilidad que afecte a tu mejor amigo, puedes sumar tu atributo más alto.',
    },
    {
      id: 'sentido-comun',
      name: 'Sentido Común',
      description:
        'Fuera de combate: Puedes ver la dificultad de cualquier tirada de habilidad si el desafío es igual o inferior a tu nivel en dicha habilidad.',
    },
  ],

  progression: {
    totalXp: 50,
    availableXp: 10,
    ethicsXp: 0,
    mentalityXp: 0,
    styleXp: 0,
  },

  attributes: {
    strength: {
      value: 0,
      skills: [
        {
          id: 'musculatura',
          name: 'Musculatura',
          value: 0,
        },
        {
          id: 'flexibilidad',
          name: 'Flexibilidad',
          value: 0,
        },
        {
          id: 'instinto',
          name: 'Instinto',
          value: 0,
        },
      ],
    },

    dexterity: {
      value: 3,
      skills: [
        {
          id: 'reflejos',
          name: 'Reflejos',
          value: 5,
        },
        {
          id: 'coordinacion',
          name: 'Coordinación',
          value: 0,
        },
        {
          id: 'sigilo',
          name: 'Sigilo',
          value: 0,
        },
      ],
    },

    vitality: {
      value: 2,
      skills: [
        {
          id: 'presencia',
          name: 'Presencia',
          value: 0,
        },
        {
          id: 'domesticar',
          name: 'Domesticar',
          value: 0,
        },
        {
          id: 'resiliencia',
          name: 'Resiliencia',
          value: 1,
        },
      ],
    },

    intelligence: {
      value: 0,
      skills: [
        {
          id: 'sentidos',
          name: 'Sentidos',
          value: 0,
        },
        {
          id: 'leer-y-escribir',
          name: 'Leer y escribir',
          value: 0,
        },
        {
          id: 'lengua-de-plata',
          name: 'Lengua de plata',
          value: 0,
        },
      ],
    },

    wisdom: {
      value: 3,
      skills: [
        {
          id: 'fe',
          name: 'Fe',
          value: 4,
        },
        {
          id: 'historia',
          name: 'Historia',
          value: 0,
        },
        {
          id: 'medicina',
          name: 'Medicina',
          value: 0,
        },
      ],
    },

    energy: {
      value: 0,
      skills: [
        {
          id: 'naturaleza',
          name: 'Naturaleza',
          value: 0,
        },
        {
          id: 'arte',
          name: 'Arte',
          value: 0,
        },
        {
          id: 'sobrenatural',
          name: 'Sobrenatural',
          value: 0,
        },
      ],
    },
  },

  resources: {
    health: {
      current: 35,
      maximum: 35,
    },

    mana: {
      current: 13,
      maximum: 13,
    },
  },

  combat: {
    initiative: 8,
    dodge: 16,
    physicalProtection: 27,

    magicalProtection: {
      fire: 14,
      water: 14,
      light: 14,
      arcane: 14,
      earth: 14,
      wind: 14,
      darkness: 14,
    },
  },

  equipment: {
    mainHand: {
      id: 'espada-t3',
      name: 'Espada',
      tier: 3,
      impact: 3,
      damage: '13 + 2d10',
    },

    secondaryHand: {
      id: 'espada-t2',
      name: 'Espada',
      tier: 2,
      impact: -2,
      damage: '9 + 2d6',
    },

    armor: [
      {
        id: 'armadura-ligera-t2',
        name: 'Armadura Ligera',
        tier: 2,
        durability: 21,
      },
      {
        id: 'casco-botas-guantes-ligeros-t2',
        name: 'Casco, Botas y Guantes ligeros',
        tier: 2,
        durability: 15,
      },
    ],
  },

  inventory: [
    {
      id: 'amuleto-t0',
      name: 'Amuleto',
      category: 'Armaduras',
      tier: 0,
      quantity: 1,
      equippedQuantity: 1,
    },
    {
      id: 'anillo-t0',
      name: 'Anillo',
      category: 'Armaduras',
      tier: 0,
      quantity: 2,
      equippedQuantity: 2,
    },
    {
      id: 'armadura-ligera-t2',
      name: 'Armadura Ligera',
      category: 'Armaduras',
      tier: 2,
      quantity: 1,
      equippedQuantity: 1,
    },
    {
      id: 'casco-botas-guantes-ligeros-t2',
      name: 'Casco, Botas y Guantes ligeros',
      category: 'Armaduras',
      tier: 2,
      quantity: 3,
      equippedQuantity: 3,
    },
    {
      id: 'espada-t2',
      name: 'Espada',
      category: 'Armas',
      tier: 2,
      quantity: 1,
      equippedQuantity: 1,
    },
    {
      id: 'espada-t3',
      name: 'Espada',
      category: 'Armas',
      tier: 3,
      quantity: 1,
      equippedQuantity: 1,
    },
    {
      id: 'bolsa-dinero-t1',
      name: 'Bolsa de dinero T1',
      category: 'Objetos Varios',
      quantity: 1,
      equippedQuantity: 0,
    },
    {
      id: 'cinturon-t0',
      name: 'Cinturón T0',
      category: 'Objetos Varios',
      quantity: 1,
      equippedQuantity: 1,
    },
    {
      id: 'manta',
      name: 'Manta',
      category: 'Objetos Varios',
      quantity: 1,
      equippedQuantity: 0,
    },
    {
      id: 'mochila-t0',
      name: 'Mochila T0',
      category: 'Objetos Varios',
      quantity: 1,
      equippedQuantity: 1,
    },
    {
      id: 'odre-con-agua',
      name: 'Odre con agua',
      category: 'Objetos Varios',
      quantity: 1,
      equippedQuantity: 0,
    },
    {
      id: 'pocion-mana-diluida',
      name: 'Poción de maná diluida',
      category: 'Objetos Varios',
      quantity: 2,
      equippedQuantity: 0,
    },
    {
      id: 'racion',
      name: 'Ración',
      category: 'Objetos Varios',
      quantity: 2,
      equippedQuantity: 0,
    },
    {
      id: 'resina-purgadora',
      name: 'Resina Purgadora',
      category: 'Objetos Varios',
      quantity: 1,
      equippedQuantity: 0,
    },
    {
      id: 'saco-dormir',
      name: 'Saco de dormir',
      category: 'Objetos Varios',
      quantity: 1,
      equippedQuantity: 0,
    },
    {
      id: 'vendas',
      name: 'Vendas',
      category: 'Objetos Varios',
      quantity: 1,
      equippedQuantity: 0,
    },
  ],

  talents: [
  {
    id: 'latido-de-emocion',
    name: 'Latido de emoción',
    requirements: 'Destreza 3, Reflejos 4',
    actionType: 'Reacción',
    source: 'Ejecutor',
    description:
      'Al esquivar un ataque obtén un nivel de la bendición Calma. Al impactar un ataque obtén un nivel de la bendición Adrenalina.',
  },
  {
    id: 'ritmo-del-combate',
    name: 'Ritmo del combate',
    requirements: 'Destreza 3, Reflejos 5',
    actionType: 'Reacción',
    source: 'Ejecutor',
    description:
      'Al comenzar tu turno puedes transformar Calma en niveles adicionales de Adrenalina. Al finalizar tu turno puedes transformar Adrenalina en niveles adicionales de Calma.',
  },
  {
    id: 'devocion-deidad',
    name: 'Devoción a [deidad]',
    source: 'Sabiduría',
    description:
      'Talento de devoción asociado a una deidad.',
  },
],

  miracles: [
  {
    id: 'chispa-esperanza',
    name: 'Chispa de la Esperanza',
    source: 'Kor',
    description:
      'Salmo de Kor adquirido por Wololo. Permite acceder a los milagros asociados a este salmo.',
  },
  {
    id: 'amanecer-esperanza',
    name: 'Amanecer de la Esperanza',
    source: 'Kor',
    description:
      'Salmo de Kor adquirido por Wololo. Permite acceder a los milagros asociados a este salmo.',
  },
],

  masteries: [
    {
      id: 'midiendo-distancias',
      name: 'Midiendo distancias',
    },
    {
      id: 'paso-del-espadachin',
      name: 'Paso del espadachín',
    },
  ],

  money: 1972.93,
}