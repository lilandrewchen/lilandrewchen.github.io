import * as T from "three";

export function streetCamera(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  draw: () => void,
  reduced: boolean,
  hit: (e: PointerEvent) => number,
  photo: () => void,
  step: (n: number) => void,
) {
  const camera = new T.PerspectiveCamera(40, 1, 0.1, 400);
  const nodes = [48, 27, 13],
    names = ["A · 三創門口", "B · 斑馬線", "C · 樓下"];
  const dialog = canvas.closest("dialog")!;
  const forward = dialog.querySelector<HTMLButtonElement>("[data-forward]")!;
  const back = dialog.querySelector<HTMLButtonElement>("[data-back]")!;
  const label = dialog.querySelector<HTMLElement>("[data-node]")!;
  const clamp = T.MathUtils.clamp,
    rad = T.MathUtils.degToRad;
  let index = 0,
    focusHeight = 20,
    yaw = 0,
    pitch = 11,
    z = 48,
    fov = 40,
    following = true;
  let vx = 0,
    vy = 0,
    lastTime = 0;
  let glide:
    | { start: number; duration: number; from: number[]; to: number[] }
    | undefined;
  function tick(time: number) {
    if (!glide && !pointers.size && (vx || vy)) {
      const dt = clamp(time - lastTime, 0, 48);
      lastTime = time;
      const decay = Math.exp(-dt / 65);
      yaw = clamp(yaw + vx * 65 * (1 - decay), -70, 70);
      pitch = clamp(pitch + vy * 65 * (1 - decay), -10, [35, 42, 55][index]);
      vx *= decay;
      vy *= decay;
      if (Math.hypot(vx, vy) < 0.001) vx = vy = 0;
    }
    if (glide) {
      const { start, duration, from, to } = glide;
      const t = T.MathUtils.smoothstep(time, start, start + duration);
      [yaw, pitch, z, fov] = from.map((v, i) => T.MathUtils.lerp(v, to[i], t));
      if (t === 1) glide = undefined;
    }
    camera.position.set(0, 1.6, z);
    camera.rotation.set(rad(pitch), rad(yaw), 0, "YXZ");
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return !!glide || (!pointers.size && !!(vx || vy));
  }
  function frame(duration = 500) {
    vx = vy = 0;
    following = true;
    const distance = nodes[index];
    const target =
      (Math.atan2(focusHeight - 1.6, distance - 0.75) * 180) / Math.PI;
    const width =
      (2 *
        Math.atan2(
          index === 2 ? 8.2 : 7.3,
          Math.hypot(distance - 0.75, focusHeight - 1.6) * camera.aspect,
        ) *
        180) /
      Math.PI;
    const angle = Math.max(
      [44, 46, 49][index],
      width,
      canvas.clientHeight < 500 ? 52 : 0,
    );
    glide = {
      start: performance.now(),
      duration: reduced ? 0 : duration,
      from: [yaw, pitch, z, fov],
      to: [
        0,
        Math.min(55, target - Math.min(5, angle * 0.09)),
        distance,
        Math.min(99, angle),
      ],
    };
    label.textContent = names[index];
    back.disabled = index === 0;
    forward.disabled = index === 2;
    draw();
  }
  function move(n: number) {
    index = clamp(index + n, 0, 2);
    frame();
  }
  function aim(dx = 0, dy = 0, scale = 1) {
    vx = vy = 0;
    following = false;
    if (glide) {
      z = nodes[index];
      glide = undefined;
    }
    yaw = clamp(yaw + dx, -70, 70);
    pitch = clamp(pitch + dy, -10, [35, 42, 55][index]);
    fov = clamp(fov * scale, 20, 99);
    draw();
  }
  forward.addEventListener("click", () => move(1), { signal });
  back.addEventListener("click", () => move(-1), { signal });
  dialog
    .querySelector("[data-reset]")!
    .addEventListener("click", () => frame(), { signal });
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      aim(0, 0, Math.exp(e.deltaY * 0.0015));
    },
    { signal, passive: false },
  );
  const pointers = new Map<number, PointerEvent>();
  let first: PointerEvent | undefined,
    action = 0,
    drag = false;
  const distance = (a: PointerEvent, b: PointerEvent) =>
    Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      vx = vy = 0;
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, e);
      first = pointers.size === 1 ? e : undefined;
      drag = false;
      action = hit(e);
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      const last = pointers.get(e.pointerId);
      if (!last) return;
      pointers.set(e.pointerId, e);
      const other = [...pointers.values()].find(
        (p) => p.pointerId !== e.pointerId,
      );
      if (other) {
        aim(0, 0, distance(last, other) / Math.max(1, distance(e, other)));
        return;
      }
      if (!first) return;
      if (!drag && distance(e, first) < 5) return;
      if (
        !drag &&
        action === 1 &&
        e.pointerType === "touch" &&
        e.timeStamp - first.timeStamp < 250 &&
        Math.abs(e.clientY - first.clientY) < 18
      )
        return;
      const prev = drag ? last : first;
      drag = true;
      const speed = fov / canvas.clientHeight;
      aim(
        (e.clientX - prev.clientX) * speed,
        (e.clientY - prev.clientY) * speed,
      );
      if (!reduced) {
        const dt = Math.max(10, e.timeStamp - prev.timeStamp);
        vx = clamp(((e.clientX - prev.clientX) * speed) / dt, -0.07, 0.07);
        vy = clamp(((e.clientY - prev.clientY) * speed) / dt, -0.07, 0.07);
        lastTime = performance.now();
      }
    },
    { signal },
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      pointers.delete(e.pointerId);
      if (drag) {
        if (performance.now() - lastTime > 70) vx = vy = 0;
        draw();
      }
      if (!first || drag) return;
      const dx = e.clientX - first.clientX;
      if (
        action === 1 &&
        Math.abs(dx) > 30 &&
        e.timeStamp - first.timeStamp < 300
      )
        step(dx < 0 ? 1 : -1);
      else if (distance(first, e) < 7) {
        if (action === 1) photo();
        else if (action) move(action / 2);
      }
      first = undefined;
    },
    { signal },
  );
  canvas.addEventListener(
    "pointercancel",
    (e) => {
      pointers.delete(e.pointerId);
      first = undefined;
    },
    { signal },
  );
  let initial = true;
  return {
    camera,
    tick,
    move,
    aim,
    frame,
    get index() {
      return index;
    },
    resize() {
      camera.aspect = canvas.clientWidth / canvas.clientHeight;
      if (following) frame(initial ? 1200 : 0);
      initial = false;
      draw();
    },
    slot(value: number) {
      if (focusHeight !== value) {
        focusHeight = value;
        if (following) frame();
      }
    },
  };
}
