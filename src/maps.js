// ===== The maps, in the order you play them. The clouds are always the last one: a new map goes in before them.
// (The numbers are only names for them, saved and sent to the others: a map keeps its number for good, wherever it is in the order)
export const WOODS = 1, SCHOOL = 2, CLOUDS = 3, BEE = 4, ORDER = [WOODS, SCHOOL, BEE, CLOUDS];
export const PLACE = { [WOODS]: 'in the woods', [SCHOOL]: 'in the school', [CLOUDS]: 'in the clouds', [BEE]: 'at the spelling bee' }, TITLE = { [WOODS]: 'the woods', [SCHOOL]: 'the school', [CLOUDS]: 'the clouds', [BEE]: 'the spelling bee' };
export const realMap = m => ORDER.includes(m) ? m : WOODS;
export const nextMap = m => ORDER[(ORDER.indexOf(m) + 1) % ORDER.length], placeOf = m => ORDER.indexOf(m) + 1;
