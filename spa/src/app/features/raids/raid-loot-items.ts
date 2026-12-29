export type ArmorType = 'cloth' | 'leather' | 'mail' | 'plate';

export type LootKind = ArmorType | 'back' | 'neck' | 'ring' | 'trinket' | 'relic';

export interface LootType {
  kind: LootKind;
  label: string;
}

export const LOOT_KINDS: ReadonlyArray<{ readonly kind: LootKind; readonly label: string }> = [
  { kind: 'cloth', label: 'Cloth' },
  { kind: 'leather', label: 'Leather' },
  { kind: 'mail', label: 'Mail' },
  { kind: 'plate', label: 'Plate' },
  { kind: 'back', label: 'Cloaks' },
  { kind: 'neck', label: 'Necklaces' },
  { kind: 'ring', label: 'Rings' },
  { kind: 'trinket', label: 'Trinkets' },
  { kind: 'relic', label: 'Relics' }
];

const ARMOR_NAMES: Readonly<Record<ArmorType, string>> = { cloth: 'Cloth', leather: 'Leather', mail: 'Mail', plate: 'Plate' };

const ARMOR: Readonly<Record<ArmorType, Readonly<Record<string, readonly number[]>>>> = {
  cloth: {
    Head: [139188, 139189],
    Shoulder: [139191, 139192],
    Chest: [138215, 139193],
    Wrist: [139187, 139196],
    Hands: [138212],
    Waist: [138217],
    Legs: [139190],
    Feet: [139194, 139195]
  },
  leather: {
    Head: [139204, 139205],
    Shoulder: [139206, 141006],
    Chest: [139207, 139208],
    Wrist: [138219, 139209],
    Hands: [139202],
    Waist: [139197, 139198],
    Legs: [139201, 139203],
    Feet: [139199, 139200]
  },
  mail: {
    Head: [139214],
    Shoulder: [139217, 139218],
    Chest: [139221],
    Wrist: [139222],
    Hands: [138214, 139213],
    Waist: [139211, 139212],
    Legs: [139215, 139216],
    Feet: [138211, 139219, 139220]
  },
  plate: {
    Head: [139229, 139231],
    Shoulder: [139232, 139233],
    Chest: [138216, 139224],
    Wrist: [138218, 139235],
    Hands: [139225, 139226],
    Waist: [139227, 139228],
    Legs: [139230],
    Feet: [139234]
  }
};

const OTHER_GEAR: ReadonlyArray<{ readonly kind: LootKind; readonly label: string; readonly items: readonly number[] }> = [
  { kind: 'back', label: 'Cloak', items: [138221, 139248] },
  { kind: 'neck', label: 'Necklace', items: [139239, 139332] },
  { kind: 'ring', label: 'Ring', items: [138220, 139236, 139237, 139238] },
  {
    kind: 'trinket',
    label: 'Trinket',
    items: [
      138222, 138224, 138225, 139320, 139321, 139322, 139323, 139324, 139325, 139326, 139327, 139328, 139329, 139330,
      139333, 139334, 139335, 139336
    ]
  },
  {
    kind: 'relic',
    label: 'Relic',
    items: [
      137008, 138226, 138227, 138228, 139249, 139250, 139251, 139252, 139253, 139254, 139255, 139256, 139257, 139258,
      139259, 139260, 139261, 139262, 139263, 139264, 139265, 139266, 139267, 139268, 139269
    ]
  }
];

const VANTUS_RECIPES: ReadonlyArray<readonly number[]> = [
  [139635, 139636, 139637, 139638, 139639, 139640, 139641],
  [137747, 137748, 137749, 137750, 137751, 137752, 137753]
];

const TYPES: ReadonlyMap<number, LootType> = new Map([
  ...(Object.keys(ARMOR) as ArmorType[]).flatMap(kind =>
    Object.entries(ARMOR[kind]).flatMap(([slot, items]) =>
      items.map((id): [number, LootType] => [id, { kind, label: `${slot} · ${ARMOR_NAMES[kind]}` }]))),
  ...OTHER_GEAR.flatMap(({ kind, label, items }) => items.map((id): [number, LootType] => [id, { kind, label }]))
]);

export function lootType(itemId: number): LootType | undefined {
  return TYPES.get(itemId);
}

export function parseLootKind(value: string | null): LootKind | undefined {
  return LOOT_KINDS.find(entry => entry.kind === value)?.kind;
}

export function itemRank(itemId: number): number | undefined {
  const place = VANTUS_RECIPES.findIndex(recipes => recipes.includes(itemId));
  return place < 0 ? undefined : place + 1;
}
