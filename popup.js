const openButton = document.getElementById('open');
const hint = document.getElementById('hint');

openButton.addEventListener('click', async () => {
  openButton.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!/^https:\/\/discord\.com\/channels\/\d{17,20}\/\d{17,20}(?:\/\d{17,20})?\/?(?:[?#]|$)/.test(tab?.url ?? '')) {
      hint.textContent = '주소가 discord.com/channels/로 시작하는 서버 채널 탭에서 열어 주세요.';
      return;
    }
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['cleaner-core.js', 'panel-view.js', 'indexed-panel.js'] });
    window.close();
  } catch {
    hint.textContent = '도구를 열지 못했습니다. Discord 탭을 새로고침한 뒤 다시 열어 주세요.';
  } finally {
    openButton.disabled = false;
  }
});
