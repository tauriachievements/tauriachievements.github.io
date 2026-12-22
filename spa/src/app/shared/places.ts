export type SamePlace<T> = (a: T, b: T) => boolean;

export function samePlaceBy<T>(value: (entry: T) => number): SamePlace<T> {
  return (a, b) => value(a) === value(b);
}

export function sharedPlaces<T>(ordered: readonly T[], same: SamePlace<T>): number[] {
  const places: number[] = [];
  ordered.forEach((entry, index) => {
    places.push(index > 0 && same(entry, ordered[index - 1]) ? places[index - 1] : index + 1);
  });
  return places;
}
