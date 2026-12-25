/** input.ts —— 桌面键鼠输入（WASD / Space / Shift / 左右键 / E / 1-3 / V / M） */

const down = new Set<string>();
const pressed = new Set<string>(); // 本帧刚按下（由 consume 消费）

export const mouse = {
  dx: 0,
  dy: 0,
  dragging: false,
  dragDist: 0,
};

let canvasEl: HTMLElement | null = null;

function onKeyDown(e: KeyboardEvent) {
  const k = e.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(k)) e.preventDefault();
  if (!down.has(k)) pressed.add(k);
  down.add(k);
}
function onKeyUp(e: KeyboardEvent) {
  down.delete(e.code);
}
export function clearAllInput() {
  down.clear();
  pressed.clear();
  mouse.dx = 0;
  mouse.dy = 0;
  mouse.dragging = false;
  mouse.dragDist = 0;
}
function onBlur() {
  clearAllInput();
}

function onMouseDown(e: MouseEvent) {
  if (!canvasEl || !(e.target instanceof Node) || !canvasEl.contains(e.target)) return;
  const locked = document.pointerLockElement === canvasEl;
  if (e.button === 0) {
    if (locked) pressed.add('Mouse0');
    else {
      mouse.dragging = true;
      mouse.dragDist = 0;
    }
  } else if (e.button === 2) {
    if (locked) pressed.add('Mouse2');
    else {
      mouse.dragging = true;
      mouse.dragDist = 0;
    }
  } else if (e.button === 1) {
    mouse.dragging = true;
    mouse.dragDist = 0;
  }
}

function onMouseUp(e: MouseEvent) {
  if (!canvasEl) return;
  const locked = document.pointerLockElement === canvasEl;
  if (mouse.dragging && !locked && e.button === 0) {
    // 未锁定时：轻点 = 请求 Pointer Lock + 普攻；拖拽 = 旋转镜头（兼容触控板）
    if (mouse.dragDist < 6) {
      pressed.add('Mouse0');
      canvasEl.requestPointerLock?.();
    }
  }
  if (mouse.dragging && !locked && e.button === 2 && mouse.dragDist < 6) pressed.add('Mouse2');
  mouse.dragging = false;
}

function onMouseMove(e: MouseEvent) {
  const locked = document.pointerLockElement === canvasEl;
  if (locked || mouse.dragging) {
    // 过滤 pointer lock 偶发的超大跳变，防止镜头乱甩
    const dx = Math.max(-80, Math.min(80, e.movementX));
    const dy = Math.max(-80, Math.min(80, e.movementY));
    mouse.dx += dx;
    mouse.dy += dy;
    if (mouse.dragging) mouse.dragDist += Math.abs(dx) + Math.abs(dy);
  }
}

function onContext(e: MouseEvent) {
  e.preventDefault();
}

export function bindInput(el: HTMLElement) {
  canvasEl = el;
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onMouseMove);
  el.addEventListener('contextmenu', onContext);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
    window.removeEventListener('mousemove', onMouseMove);
    el.removeEventListener('contextmenu', onContext);
  };
}

export const isDown = (code: string) => down.has(code);
export function consume(code: string) {
  if (pressed.has(code)) {
    pressed.delete(code);
    return true;
  }
  return false;
}
export function clearPressed() {
  pressed.clear();
}
export function takeMouse() {
  const r = { dx: mouse.dx, dy: mouse.dy };
  mouse.dx = 0;
  mouse.dy = 0;
  return r;
}
export const isLocked = () => !!canvasEl && document.pointerLockElement === canvasEl;
