const DEBUGGER_VERSION = "1.3";
const attachedTabs = new Set();

chrome.debugger.onDetach.addListener((source) => {
  if (typeof source.tabId === "number") {
    attachedTabs.delete(source.tabId);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) {
    return false;
  }

  const tabId = sender.tab?.id;
  if (typeof tabId !== "number") {
    sendResponse({ ok: false, error: "Google Docs Typer could not determine the active tab." });
    return false;
  }

  (async () => {
    switch (message.type) {
      case "docs-typer:start-session":
        await ensureAttached(tabId);
        await chrome.debugger.sendCommand({ tabId }, "Page.bringToFront");
        sendResponse({ ok: true });
        break;
      case "docs-typer:insert-text":
        await ensureAttached(tabId);
        await chrome.debugger.sendCommand({ tabId }, "Input.insertText", {
          text: String(message.text ?? "")
        });
        sendResponse({ ok: true });
        break;
      case "docs-typer:press-key":
        await ensureAttached(tabId);
        await dispatchSpecialKey(tabId, message.key);
        sendResponse({ ok: true });
        break;
      case "docs-typer:stop-session":
        await detachFromTab(tabId);
        sendResponse({ ok: true });
        break;
      default:
        sendResponse({ ok: false, error: `Unknown message type: ${message.type}` });
        break;
    }
  })().catch((error) => {
    sendResponse({
      ok: false,
      error: toFriendlyError(error)
    });
  });

  return true;
});

async function ensureAttached(tabId) {
  if (attachedTabs.has(tabId)) {
    return;
  }

  try {
    await chrome.debugger.attach({ tabId }, DEBUGGER_VERSION);
  } catch (error) {
    const message = String(error?.message ?? error);

    if (!message.includes("Another debugger is already attached")) {
      throw error;
    }

    try {
      await chrome.debugger.sendCommand({ tabId }, "Runtime.evaluate", {
        expression: "void 0",
        returnByValue: true
      });
    } catch (verificationError) {
      throw new Error(
        "Chrome could not attach to this tab because another debugger is already using it. Close DevTools for this tab and try again."
      );
    }
  }

  attachedTabs.add(tabId);
}

async function detachFromTab(tabId) {
  try {
    await chrome.debugger.detach({ tabId });
  } catch (error) {
    const message = String(error?.message ?? error);
    if (
      !message.includes("No target with given id") &&
      !message.includes("Debugger is not attached")
    ) {
      throw error;
    }
  } finally {
    attachedTabs.delete(tabId);
  }
}

async function dispatchSpecialKey(tabId, key) {
  const definition = SPECIAL_KEYS[key];
  if (!definition) {
    throw new Error(`Unsupported key: ${key}`);
  }

  await chrome.debugger.sendCommand({ tabId }, "Input.dispatchKeyEvent", {
    type: "rawKeyDown",
    ...definition
  });

  await chrome.debugger.sendCommand({ tabId }, "Input.dispatchKeyEvent", {
    type: "keyUp",
    ...definition
  });
}

function toFriendlyError(error) {
  const message = String(error?.message ?? error);
  if (message.includes("Cannot access a chrome://")) {
    return "Chrome refused to send input to this page.";
  }
  return message;
}

const SPECIAL_KEYS = {
  Enter: {
    code: "Enter",
    key: "Enter",
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
    text: "\r",
    unmodifiedText: "\r"
  },
  Tab: {
    code: "Tab",
    key: "Tab",
    windowsVirtualKeyCode: 9,
    nativeVirtualKeyCode: 9,
    text: "\t",
    unmodifiedText: "\t"
  },
  Backspace: {
    code: "Backspace",
    key: "Backspace",
    windowsVirtualKeyCode: 8,
    nativeVirtualKeyCode: 8
  }
};
