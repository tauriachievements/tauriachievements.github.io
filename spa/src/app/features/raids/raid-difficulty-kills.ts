import { DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { injectQueryParamMap, injectReplaceUrl } from '../../core/url-state';
import { defaultDifficulty } from './raid-logs';
import { RaidLogsDataService } from './raid-logs-data.service';
import { RaidDifficulty, RaidKillDetails, RaidLogsIndex } from './raid-logs.types';

export function injectDifficultyKills() {
  const data = inject(RaidLogsDataService);
  const destroyRef = inject(DestroyRef);
  const replaceUrl = injectReplaceUrl();

  const index = signal<RaidLogsIndex | undefined>(undefined);
  const isLoading = signal(true);
  const loadError = signal<string | undefined>(undefined);
  const kills = signal<readonly RaidKillDetails[]>([]);
  const killsLoading = signal(false);
  const killsError = signal<string | undefined>(undefined);
  const requestedDifficulty = signal(data.lastDifficulty());
  let killsRequest = 0;

  const difficulty = computed(() => {
    const difficulties = index()?.difficulties ?? [];
    return difficulties.find(entry => entry.slug === requestedDifficulty() && entry.kills > 0)
      ?? defaultDifficulty(difficulties);
  });

  function loadKills(raid: RaidLogsIndex, picked: RaidDifficulty): void {
    const request = ++killsRequest;
    kills.set([]);
    killsLoading.set(true);
    killsError.set(undefined);

    data.difficultyKills(raid, picked)
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe({
        next: loaded => {
          if (request !== killsRequest) {
            return;
          }
          kills.set(loaded);
          killsLoading.set(false);
        },
        error: error => {
          if (request !== killsRequest) {
            return;
          }
          console.error('Failed to load the raid rosters:', error);
          killsError.set('The raid rosters could not be loaded.');
          killsLoading.set(false);
        }
      });
  }

  function retryKills(): void {
    const raid = index();
    const picked = difficulty();
    if (raid && picked) {
      loadKills(raid, picked);
    }
  }

  function load(): void {
    isLoading.set(true);
    loadError.set(undefined);
    data.index()
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe({
        next: loaded => {
          index.set(loaded);
          isLoading.set(false);
          retryKills();
        },
        error: error => {
          console.error('Failed to load the raid logs:', error);
          loadError.set('The raid logs could not be loaded.');
          isLoading.set(false);
        }
      });
  }

  function request(slug: string): void {
    requestedDifficulty.set(slug);
    data.lastDifficulty.set(slug);
  }

  function setDifficulty(slug: string): void {
    if (slug === difficulty()?.slug) {
      return;
    }

    request(slug);
    replaceUrl({ difficulty: difficulty()?.slug ?? null });
    retryKills();
  }

  injectQueryParamMap()
    .pipe(takeUntilDestroyed(destroyRef))
    .subscribe(params => {
      const requested = params.get('difficulty');
      if (!requested) {
        return;
      }

      const shown = difficulty();
      request(requested);
      if (difficulty() !== shown) {
        retryKills();
      }
    });

  return {
    index: index.asReadonly(),
    isLoading: isLoading.asReadonly(),
    loadError: loadError.asReadonly(),
    kills: kills.asReadonly(),
    killsLoading: killsLoading.asReadonly(),
    killsError: killsError.asReadonly(),
    killsReady: computed(() => !killsLoading() && !killsError()),
    lastEdited: computed(() => index()?.generatedAt),
    difficulty,
    load,
    retryKills,
    setDifficulty
  };
}
