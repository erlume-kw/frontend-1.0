'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useRouter } from '@/i18n/navigation';
import SignInPromptModal from '@/components/SignInPromptModal';
import {
  getMe,
  getAccessToken,
  fetchWishlist,
  addToWishlist,
  removeFromWishlist,
  type Item,
} from '@/services/api';
import { getItemThumbnail } from '@/lib/itemThumbnail';

export interface WishlistItem {
  id: string;
  brand: string;
  sub: string;
  price: string;
  imageUri?: string;
}

interface WishlistContextType {
  items: WishlistItem[];
  toggleWishlist: (item: WishlistItem) => void;
  isInWishlist: (id: string) => boolean;
  count: number;
  /** Re-fetch the signed-in user's wishlist. Call after login so it loads
   *  without a full page refresh. */
  reload: () => Promise<void>;
}

const WishlistContext = createContext<WishlistContextType>({
  items: [],
  toggleWishlist: () => {},
  isInWishlist: () => false,
  count: 0,
  reload: async () => {},
});

const toWishlistItem = (i: Item): WishlistItem => ({
  id: i._id,
  brand: i.brandName,
  sub: i.itemName,
  price: `${i.listingPrice} KWD`,
  imageUri: getItemThumbnail(i),
});

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  // Shown when a guest tries to save a bag — saving requires an account, which
  // is exactly the signup we want. Lives in the context so EVERY ♥ (product,
  // home, /new, drops, cards) prompts, not just the product page.
  const [signInPromptOpen, setSignInPromptOpen] = useState(false);

  // Load the signed-in user's saved wishlist from the backend. Guests get an
  // empty list — the ♥ prompts them to sign in before anything is saved, which
  // is what turns a "like" into a new account.
  const reload = useCallback(async () => {
    try {
      const token = await getAccessToken();
      if (!token) {
        setUserId(null);
        setItems([]);
        return;
      }
      const me = await getMe();
      setUserId(me._id);
      const saved = await fetchWishlist(me._id);
      setItems(saved.map(toWishlistItem));
    } catch {
      // Not logged in / request failed — treat as empty, never crash the app.
      setUserId(null);
      setItems([]);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Account-backed and optimistic: update the UI immediately, persist to the
  // backend, and re-sync from the server if the write fails. Callers only reach
  // here when logged in (handleWishlistPress shows a sign-in prompt to guests),
  // so a missing userId is treated defensively as "ignore".
  const toggleWishlist = useCallback(
    (item: WishlistItem) => {
      if (!userId) {
        // Guest tried to save → make them sign in / create an account first.
        setSignInPromptOpen(true);
        return;
      }
      setItems((prev) => {
        const has = prev.some((i) => i.id === item.id);
        if (has) {
          void removeFromWishlist(userId, item.id).catch(() => void reload());
          return prev.filter((i) => i.id !== item.id);
        }
        void addToWishlist(userId, item.id).catch(() => void reload());
        return [...prev, item];
      });
    },
    [userId, reload],
  );

  const isInWishlist = (id: string) => items.some((i) => i.id === id);

  return (
    <WishlistContext.Provider value={{ items, toggleWishlist, isInWishlist, count: items.length, reload }}>
      {children}
      <SignInPromptModal
        visible={signInPromptOpen}
        onClose={() => setSignInPromptOpen(false)}
        onSignIn={() => {
          setSignInPromptOpen(false);
          router.push('/sign-in');
        }}
      />
    </WishlistContext.Provider>
  );
}

export const useWishlist = () => useContext(WishlistContext);
