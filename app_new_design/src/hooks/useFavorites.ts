import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  getFavorites, loadFavorites, refreshFavorites, removeFavorite, subscribeFavorites, toggleFavorite,
  type FavoriteItem,
} from '../lib/favoritesStore';

export type { FavoriteItem };

/** The signed-in account's favorites (or the guest's), shared by every component that uses this hook. */
export function useFavorites() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { items, status } = useSyncExternalStore(subscribeFavorites, () => getFavorites(userId));

  useEffect(() => {
    if (userId) loadFavorites(userId);
  }, [userId]);

  return {
    favorites: items,
    status,
    isFavorite: (id: string) => items.some(i => i.id === id),
    toggleFavorite: (item: FavoriteItem) => toggleFavorite(userId, item),
    removeFavorite: (id: string) => removeFavorite(userId, id),
    /** Reads the list again, for changes made on another device. */
    refresh: useCallback(() => { if (userId) void refreshFavorites(userId); }, [userId]),
  };
}
