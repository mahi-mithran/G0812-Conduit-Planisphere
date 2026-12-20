// Keyboard, pointer drag and on-screen buttons. Only reports actions; owns no game rules.
export function createInput({ root, canvas, onAction, canCapture = () => true }) {
  let dragging = false;
  const onKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const play = canCapture();
    if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); onAction({ type: 'pause' }); return; }
    if (e.code === 'KeyH') { e.preventDefault(); onAction({ type: 'help' }); return; }
    if (e.code === 'KeyM') { e.preventDefault(); onAction({ type: 'toggleSfx' }); return; }
    if (!play) return;
    if (/^Digit[1-7]$/.test(e.code)) { e.preventDefault(); onAction({ type: 'selectIndex', idx: Number(e.code[5]) - 1 }); return; }
    const map = {
      KeyQ: ['select', -1], KeyE: ['select', 1], ArrowUp: ['select', -1], ArrowDown: ['select', 1],
      KeyA: ['spin', -1], KeyD: ['spin', 1], ArrowLeft: ['spin', -1], ArrowRight: ['spin', 1],
    };
    if (e.code === 'Tab') { e.preventDefault(); onAction({ type: 'select', dir: e.shiftKey ? -1 : 1 }); return; }
    if (map[e.code]) { e.preventDefault(); onAction({ type: map[e.code][0], dir: map[e.code][1] }); return; }
    if (e.code === 'KeyR') { onAction({ type: 'reset' }); return; }
    if (e.code === 'KeyF') { onAction({ type: 'flush' }); return; }
    if (e.code === 'Space' || e.code === 'Enter') {
      if (e.target && e.target.tagName === 'BUTTON') return; // focused buttons activate natively
      e.preventDefault();
      if (!e.repeat) onAction({ type: 'snap' });
    }
  };
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp }; };
  const down = (e) => { dragging = true; if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ } } onAction({ type: 'pointerDown', ...pos(e) }); };
  const move = (e) => onAction({ type: 'pointerMove', ...pos(e) });
  const leave = () => { if (!dragging) onAction({ type: 'pointerLeave' }); };
  const wheel = (e) => {
    if (!canCapture()) return;
    e.preventDefault();
    onAction({ type: 'wheel', ...pos(e), deltaY: e.deltaY });
  };
  const up = () => { if (dragging) { dragging = false; onAction({ type: 'pointerUp' }); } };
  const click = (e) => {
    const b = e.target.closest && e.target.closest('[data-action]');
    if (!b || !root.contains(b)) return;
    const type = b.dataset.action;
    onAction(b.dataset.dir ? { type, dir: Number(b.dataset.dir) } : { type });
  };
  window.addEventListener('keydown', onKey);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerleave', leave);
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  root.addEventListener('click', click);
  return {
    destroy() {
      window.removeEventListener('keydown', onKey);
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerleave', leave); canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up);
      root.removeEventListener('click', click);
    },
  };
}
