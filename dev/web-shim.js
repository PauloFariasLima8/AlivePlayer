/*
 * Adaptador de desenvolvimento para abrir o player fora da extensão.
 *
 * O player usa chrome.storage.local para preferências e progresso. Em uma
 * página web normal essa API não existe, então este shim a implementa sobre
 * localStorage. Ele não é carregado pela extensão.
 */
(function () {
  "use strict";

  const PREFIX = "aliveplayer.web.";
  const LEGACY_PREFIX = "musicplay.web.";
  const storage = window.localStorage;

  function migrateLegacyStorage() {
    const keys = [];
    for (let index = 0; index < storage.length; index++) {
      const fullKey = storage.key(index);
      if (fullKey?.startsWith(LEGACY_PREFIX)) keys.push(fullKey);
    }

    for (const fullKey of keys) {
      const value = storage.getItem(fullKey);
      const nextKey = PREFIX + fullKey.slice(LEGACY_PREFIX.length);
      if (value != null && storage.getItem(nextKey) == null) {
        storage.setItem(nextKey, value);
      }
      storage.removeItem(fullKey);
    }
  }

  migrateLegacyStorage();

  function parse(raw) {
    if (raw == null) return undefined;
    try {
      return JSON.parse(raw);
    } catch {
      return undefined;
    }
  }

  function read(key) {
    try {
      return parse(storage.getItem(PREFIX + key));
    } catch {
      return undefined;
    }
  }

  function write(key, value) {
    storage.setItem(PREFIX + key, JSON.stringify(value));
  }

  function remove(key) {
    storage.removeItem(PREFIX + key);
  }

  const local = {
    async get(keys) {
      if (keys == null) {
        const result = {};
        for (let index = 0; index < storage.length; index++) {
          const fullKey = storage.key(index);
          if (!fullKey || !fullKey.startsWith(PREFIX)) continue;
          const key = fullKey.slice(PREFIX.length);
          const value = parse(storage.getItem(fullKey));
          if (value !== undefined) result[key] = value;
        }
        return result;
      }

      if (typeof keys === "string") {
        const value = read(keys);
        return value === undefined ? {} : { [keys]: value };
      }

      if (Array.isArray(keys)) {
        const result = {};
        for (const key of keys) {
          const value = read(key);
          if (value !== undefined) result[key] = value;
        }
        return result;
      }

      if (typeof keys === "object") {
        const result = {};
        for (const [key, fallback] of Object.entries(keys)) {
          const value = read(key);
          result[key] = value === undefined ? fallback : value;
        }
        return result;
      }

      return {};
    },

    async set(items) {
      for (const [key, value] of Object.entries(items || {})) {
        write(key, value);
      }
    },

    async remove(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const key of list) remove(key);
    },

    async clear() {
      const keys = [];
      for (let index = 0; index < storage.length; index++) {
        const fullKey = storage.key(index);
        if (fullKey?.startsWith(PREFIX)) keys.push(fullKey);
      }
      for (const key of keys) storage.removeItem(key);
    }
  };

  const chromeApi = globalThis.chrome || (globalThis.chrome = {});
  if (!chromeApi.storage) chromeApi.storage = {};
  if (!chromeApi.storage.local) chromeApi.storage.local = local;
  globalThis.__ALIVEPLAYER_WEB_DEMO__ = true;

  if ("serviceWorker" in navigator && location.protocol !== "chrome-extension:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }
})();
