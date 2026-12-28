document.getElementById('edit').onclick = () => chrome.runtime.openOptionsPage();
document.getElementById('open').onclick = async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['match', 'dom', 'engine', 'panel'].map((f) => `src/${f}.js`) });
    window.close();
  } catch {
    document.getElementById('msg').textContent = 'The panel can\'t open on this page. Try it on a job application page.';
  }
};
