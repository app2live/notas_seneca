import {
  DEFAULT_SENECA_SELECTORS,
  applyFillInstructions,
  buildAnonymousDomDiagnostic,
  fillSingleModalStudent,
  findModalSaveButton,
  scanSenecaDom,
  type FillInstruction,
} from '../adapters/senecaDomAdapter';

export type ExtensionMessage =
  | { type: 'PING' }
  | { type: 'SCAN_DOM' }
  | { type: 'GET_DOM_DIAGNOSTIC' }
  | {
      type: 'APPLY_GRADES';
      instructions: FillInstruction[];
      autoSave?: boolean;
      overwriteExisting?: boolean;
    }
  | { type: 'FILL_STEP_STUDENT'; instruction: FillInstruction; queue?: FillInstruction[]; index?: number }
  | { type: 'CLEAR_STEP_QUEUE' };

let stepQueue: FillInstruction[] = [];
let stepIndex = 0;
let saveListenerInstalled = false;

function installSaveAdvanceListener(): void {
  if (saveListenerInstalled) return;
  saveListenerInstalled = true;

  document.addEventListener(
    'click',
    (event) => {
      if (!event.isTrusted || stepQueue.length === 0 || stepIndex >= stepQueue.length) return;
      const target = event.target as Element | null;
      const clickedBtn = target?.closest('button');
      if (!clickedBtn) return;
      const modal = document.querySelector(DEFAULT_SENECA_SELECTORS.modalContainer);
      if (!modal) return;
      const saveBtn = findModalSaveButton(modal, DEFAULT_SENECA_SELECTORS);
      if (!saveBtn || (clickedBtn !== saveBtn && !saveBtn.contains(clickedBtn))) return;

      const currentIdx = stepIndex;
      const next = stepQueue[currentIdx];
      if (!next) return;

      setTimeout(() => {
        if (stepQueue.length === 0 || stepIndex !== currentIdx) return;
        const res = fillSingleModalStudent(next, { autoSave: false }, document);
        if (res.filled) {
          stepIndex = currentIdx + 1;
          const total = stepQueue.length;
          try {
            void chrome.runtime.sendMessage({
              type: 'STEP_ADVANCED',
              filledCount: stepIndex,
              total,
              overwroteExisting: res.overwroteExisting,
              existingValue: res.existingValue,
            });
          } catch {
            // Side panel may be closed; ignore cleanly.
          }
          if (stepIndex >= total) {
            stepQueue = [];
            stepIndex = 0;
          }
        }
      }, 60);
    },
    true,
  );
}

chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
  if (message.type === 'PING') {
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === 'SCAN_DOM') {
    try {
      sendResponse({ ok: true, data: scanSenecaDom(document) });
    } catch (err) {
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
    return false;
  }

  if (message.type === 'GET_DOM_DIAGNOSTIC') {
    try {
      sendResponse({ ok: true, data: buildAnonymousDomDiagnostic(document) });
    } catch (err) {
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
    return false;
  }

  if (message.type === 'CLEAR_STEP_QUEUE') {
    stepQueue = [];
    stepIndex = 0;
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === 'FILL_STEP_STUDENT') {
    try {
      const data = fillSingleModalStudent(message.instruction, { autoSave: false }, document);
      if (data.filled && Array.isArray(message.queue)) {
        stepQueue = message.queue;
        stepIndex = (message.index ?? 0) + 1;
        if (stepIndex < stepQueue.length) {
          installSaveAdvanceListener();
        } else {
          stepQueue = [];
          stepIndex = 0;
        }
      }
      sendResponse({ ok: true, data });
    } catch (err) {
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
    return false;
  }

  if (message.type === 'APPLY_GRADES') {
    stepQueue = [];
    stepIndex = 0;
    applyFillInstructions(
      message.instructions,
      {
        autoSave: Boolean(message.autoSave),
        overwriteExisting: message.overwriteExisting ?? true,
      },
      document,
    )
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err: unknown) =>
        sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      );
    return true; // keep message channel open for async response
  }

  sendResponse({ ok: false, error: 'Unknown message type' });
  return false;
});
