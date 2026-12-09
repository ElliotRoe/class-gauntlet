/**
 * Medieval Team names (and, in the singular, students' nicknames), two words paired the way GitHub names repositories:
 * "Gilded Griffins", "Iron Wyverns". Pairs that share a first letter are
 * favoured, because they're more fun to say.
 */

const ADJECTIVES = [
  'Bold',
  'Brave',
  'Bronze',
  'Copper',
  'Crimson',
  'Crowned',
  'Dread',
  'Emerald',
  'Fearless',
  'Gallant',
  'Gilded',
  'Golden',
  'Grim',
  'Hidden',
  'Iron',
  'Jade',
  'Mighty',
  'Misty',
  'Moss',
  'Noble',
  'Oaken',
  'Royal',
  'Ruby',
  'Rune',
  'Scarlet',
  'Silver',
  'Sly',
  'Stone',
  'Storm',
  'Swift',
  'Thorn',
  'Valiant',
  'Wild',
  'Wise',
];

const NOUNS = [
  'Archers',
  'Bards',
  'Basilisks',
  'Bears',
  'Castles',
  'Dragons',
  'Druids',
  'Falcons',
  'Foxes',
  'Gargoyles',
  'Giants',
  'Griffins',
  'Guardians',
  'Hawks',
  'Heralds',
  'Jesters',
  'Knights',
  'Lions',
  'Mages',
  'Monks',
  'Owls',
  'Pegasi',
  'Ravens',
  'Rogues',
  'Sages',
  'Squires',
  'Stags',
  'Trolls',
  'Unicorns',
  'Vikings',
  'Wizards',
  'Wolves',
  'Wyverns',
];

const pick = <T>(list: T[], random: () => number): T => list[Math.floor(random() * list.length)];

const IRREGULAR: Record<string, string> = { Foxes: 'Fox', Pegasi: 'Pegasus', Wolves: 'Wolf' };
const SINGULAR = NOUNS.map((noun) => IRREGULAR[noun] ?? noun.slice(0, -1));

/** Two words that none of `taken` already is, or null after enough tries. */
function freshPair(nouns: string[], taken: string[], random: () => number): string | null {
  const used = new Set(taken.map((name) => name.toLowerCase()));
  for (let tries = 0; tries < 200; tries++) {
    const adjective = pick(ADJECTIVES, random);
    // Most of the time, match the first letter when a noun allows it.
    const matching = nouns.filter((noun) => noun[0] === adjective[0]);
    const noun = matching.length && random() < 0.7 ? pick(matching, random) : pick(nouns, random);
    const name = `${adjective} ${noun}`;
    if (!used.has(name.toLowerCase())) return name;
  }
  return null;
}

/** A name none of `taken` already has. */
export function teamName(taken: string[], random: () => number = Math.random): string {
  return freshPair(NOUNS, taken, random) ?? `Team ${taken.length + 1}`;
}

/** A nickname a student can take with one tap, in the same style: "Gilded Griffin", "Iron Wyvern". */
export function studentName(taken: string[] = [], random: () => number = Math.random): string {
  return freshPair(SINGULAR, taken, random) ?? `${pick(ADJECTIVES, random)} ${pick(SINGULAR, random)}`;
}

export function teamNames(count: number, random: () => number = Math.random): string[] {
  const names: string[] = [];
  while (names.length < count) names.push(teamName(names, random));
  return names;
}
