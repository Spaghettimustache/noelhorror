// ===== The maps, in the order you play them. The clouds are always the last one: a new map goes in before them.
export const WOODS = 1, SCHOOL = 2, CLOUDS = 3, LAST = CLOUDS;
export const PLACE = { [WOODS]: 'in the woods', [SCHOOL]: 'in the school', [CLOUDS]: 'in the clouds' }, TITLE = { [WOODS]: 'the woods', [SCHOOL]: 'the school', [CLOUDS]: 'the clouds' };
export const realMap = m => Number.isInteger(m) && m >= 1 && m <= LAST ? m : WOODS;
export const nextMap = m => m >= LAST ? WOODS : m + 1;
