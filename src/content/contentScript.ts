import {
  applyFillInstructions,
  buildAnonymousDomDiagnostic,
  fillSingleModalStudent,
  scanSenecaDom,
  type FillInstruction,
} from '../adapters/senecaDomAdapter';

export type ExtensionMessage =
  | { type: 'PING' }
  | { type: 'SCAN_DOM' }
  | { type: 'GET_DOM_DIAGNOSTIC' }
  | { type: 'APPLY_GRADES'; instructions: FillInstruction[]; autoSave?: boolean }
  | { type: 'FILL_STEP_STUDENT'; instruction: FillInstruction };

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

  if (message.type === 'FILL_STEP_STUDENT') {
    try {
      const data = fillSingleModalStudent(message.instruction, { autoSave: false }, document);
      sendResponse({ ok: true, data });
    } catch (err) {
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
    return false;
  }

  if (message.type === 'APPLY_GRADES') {
    applyFillInstructions(message.instructions, { autoSave: Boolean(message.autoSave) }, document)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err: unknown) =>
        sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      );
    return true; // keep message channel open for async response
  }

  sendResponse({ ok: false, error: 'Unknown message type' });
  return false;
});
