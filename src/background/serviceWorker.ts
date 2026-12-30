chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((err: unknown) => {
    console.error('[notas-seneca] Failed to configure sidePanel behavior:', err);
  });
