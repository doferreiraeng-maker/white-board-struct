export const fingerDrawingKey = 'whiteboard-struct.draw-with-finger.v1';

export function readFingerDrawing(): boolean {
  try { return localStorage.getItem(fingerDrawingKey) !== 'off'; }
  catch { return true; }
}

export function saveFingerDrawing(enabled: boolean): boolean {
  try { localStorage.setItem(fingerDrawingKey, enabled ? 'on' : 'off'); }
  catch { /* The current session can still use the preference. */ }
  return enabled;
}

export function penEraser({ pointerType, button, buttons }: {
  pointerType: string; button: number; buttons: number;
}): boolean {
  // Pointer Events distinguishes the inverted pen from the barrel button.
  return pointerType === 'pen' && (button === 5 || (buttons & 32) !== 0);
}
