const PLAYER_PAGE = "player.html";

async function getPlayerTabId() {
  const playerUrl = chrome.runtime.getURL(PLAYER_PAGE);

  // getContexts encontra a página mesmo depois de reiniciar o navegador,
  // quando o storage.session já foi limpo. Disponível a partir do Chrome 116.
  if (typeof chrome.runtime.getContexts === "function") {
    try {
      const contexts = await chrome.runtime.getContexts({
        contextTypes: ["TAB"],
        documentUrls: [playerUrl]
      });
      const context = contexts.find((item) => Number.isInteger(item.tabId));
      if (context) return context.tabId;
    } catch {
    }
  }

  try {
    const stored = await chrome.storage.session.get("playerTabId");
    if (Number.isInteger(stored.playerTabId)) return stored.playerTabId;
  } catch {
  }

  return null;
}

async function openPlayer() {
  const tabId = await getPlayerTabId();

  if (Number.isInteger(tabId)) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (Number.isInteger(tab.windowId)) {
        await chrome.windows.update(tab.windowId, { focused: true });
      }
      try {
        await chrome.storage.session.set({ playerTabId: tab.id });
      } catch {
      }
      return;
    } catch {
      try {
        await chrome.storage.session.remove("playerTabId");
      } catch {
      }
    }
  }

  const created = await chrome.windows.create({
    url: chrome.runtime.getURL(PLAYER_PAGE),
    type: "popup",
    focused: true,
    width: 1280,
    height: 800
  });

  const tab = created.tabs && created.tabs.find((item) => Number.isInteger(item.id));
  if (tab) {
    try {
      await chrome.storage.session.set({ playerTabId: tab.id });
    } catch {
    }
  }
}

chrome.action.onClicked.addListener(() => {
  openPlayer();
});

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    openPlayer();
  }
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  try {
    const stored = await chrome.storage.session.get("playerTabId");
    if (stored.playerTabId === tabId) {
      await chrome.storage.session.remove("playerTabId");
    }
  } catch {
  }
});
