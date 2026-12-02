let mountedMockScreens = [];
window.MockHub.registerScreen('f-users', mountUserDirectory(document.getElementById('f-users'), window.MockHub));
window.MockHub.registerScreen('f-portal', mountHomePortal(document.getElementById('f-portal'), window.MockHub));
mountBudgetCalendar(document.getElementById('f-budget'), window.MockHub, window.MOCK_SEED.today);
function remountMockScreens() {
  const hub = window.MockHub;
  const bridge = {MockHub:hub, postMessage:message => hub.receiveViewMessage(message)};
  if (mountedMockScreens.length) hub.setIssueUrl(null);
  mountedMockScreens.forEach(screen => screen.destroy());
  mountedMockScreens = [];
  for (const [id, name] of [['f-gantt','gantt'], ['f-cal','calendar'], ['f-kousu','kousu']]) {
    const mounted = mountMockView(document.getElementById(id), name, bridge);
    mountedMockScreens.push(mounted);
    hub.registerScreen(id, {...mounted.api, receiveMessage:mounted.receiveMessage});
  }
  hub.switchTab(hub.state.activeTab);
}

remountMockScreens();

window.MockHub.openIssueFromUrl();
