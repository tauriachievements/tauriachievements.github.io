export type RowImageState = 'waiting' | 'loading' | 'settled';

export interface RowImagesStep<T> {
  readonly start: readonly T[];
  readonly show: readonly T[];
}

export function nextRowImages<T>(
  rows: ReadonlyArray<ReadonlyArray<T>>,
  stateOf: (image: T) => RowImageState,
  downloadsAtOnce: number
): RowImagesStep<T> {
  const images = rows.flat();
  const loading = images.filter(image => stateOf(image) === 'loading').length;
  const firstUnsettledRow = rows.findIndex(row => row.some(image => stateOf(image) !== 'settled'));

  return {
    start: images.filter(image => stateOf(image) === 'waiting').slice(0, Math.max(0, downloadsAtOnce - loading)),
    show: firstUnsettledRow < 0 ? images : rows.slice(0, firstUnsettledRow).flat()
  };
}
