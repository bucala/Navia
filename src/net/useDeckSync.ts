import { useEffect } from 'react';
import { cacheDecks, type SavedDeck } from './deckCache';
import { deckApi } from './profile';
import { useProfileContext } from './ProfileContext';

/** Refreshes the local deck copy once the profile is known (see deckCache.ts). */
export function useDeckSync(): void {
  const { profile } = useProfileContext();
  useEffect(() => {
    if (!profile) return;
    deckApi<{ decks: SavedDeck[] }>('/api/decks/list', profile)
      .then((data) => cacheDecks(data.decks))
      // Offline or no server: keep whatever copy we already have.
      .catch(() => {});
  }, [profile]);
}
