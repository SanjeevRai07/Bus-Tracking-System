
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing Supabase URL or Anon Key. Check your environment variables."
  );
}

// Give every browser tab its own authentication identity.
const TAB_ID_KEY = "aju-smart-bus-tab-id";

function getTabId(): string {
  if (typeof window === "undefined") {
    return "server";
  }

  try {
    let tabId = window.sessionStorage.getItem(TAB_ID_KEY);

    if (!tabId) {
      tabId =
        window.crypto?.randomUUID?.() ??
        `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;

      window.sessionStorage.setItem(TAB_ID_KEY, tabId);
    }

    return tabId;
  } catch {
    // Fallback if sessionStorage is unavailable.
    if (!window.name.startsWith("aju-smart-bus-tab-")) {
      window.name =
        `aju-smart-bus-tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }

    return window.name;
  }
}

function getBrowserStorage(): Storage | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.sessionStorage;
  } catch {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }
}

const authStorage = {
  getItem(key: string): string | null {
    try {
      return getBrowserStorage()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },

  setItem(key: string, value: string): void {
    try {
      getBrowserStorage()?.setItem(key, value);
    } catch (error) {
      console.error("Supabase session storage error:", error);
    }
  },

  removeItem(key: string): void {
    try {
      getBrowserStorage()?.removeItem(key);
    } catch (error) {
      console.error("Supabase session removal error:", error);
    }
  },
};

const tabId = getTabId();

export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey,
  {
    auth: {
      storage: authStorage,

      // Different tabs use different keys and auth broadcasts.
      storageKey: `aju-smart-bus-auth-${tabId}`,

      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },

    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  }
);
