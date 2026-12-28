chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'open-options') chrome.runtime.openOptionsPage();
});
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.runtime.openOptionsPage();
});
