const NEUTRAL_PANDAREN = 24;
const ALLIANCE_PANDAREN = 25;

export const getRaceIconPath = (race: string | number, gender: string | number): string => {
  const portrait = Number(race) === NEUTRAL_PANDAREN ? ALLIANCE_PANDAREN : race;
  return `assets/race-icons/${portrait}-${gender}.webp`;
};
