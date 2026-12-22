import * as T from "three";
import { runs, kanbanSrc, defaultMidRun } from "../../data/kanban";
import manifest from "../../data/kanban-textures.json";
import { streetCamera } from "./camera";
import { city, lettering } from "./city";
import { textures } from "./textures";
import { board } from "./transition";

const base = import.meta.env.BASE_URL.replace(/\/$/, "");
const defaults = {
  "upper-banner": { lift: 14, widthRatio: 0.85 },
  "lower-banner": { lift: 2.2, widthRatio: 0.95 },
  "mid-board": { lift: 3.5, widthRatio: 0.9 },
};
type Panel = {
  position: keyof typeof defaults;
  texture: string;
  aspect: number;
  lift?: number;
  widthRatio?: number;
};
type Slots = Record<
  string,
  {
    slot: "top" | "mid" | "legacy" | "custom";
    panels?: Panel[];
    hideTop?: boolean;
    note?: string;
    texture?: string;
    aspect?: number;
    /** Per-run mid banner rectified from the same photo */
    mid?: { texture: string; aspect?: number };
    /** Joint campaign: a second board shown beside the main one */
    partner?: { texture: string; aspect?: number; label?: string };
    /** This run is the partner half of another run's joint campaign */
    pairOf?: string;
  }
>;
const entries = manifest.runs as unknown as Slots;
// Runs whose photo lacks a usable mid banner borrow this board (OOH 28 shiba).
const defaultMid = entries[defaultMidRun]?.panels?.[0];

export function createExplorer(
  dialog: HTMLDialogElement,
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  const scene = new T.Scene();
  let raf = 0,
    timeout = 0,
    hold = 0;
  const observer = new ResizeObserver(resize);
  const owned = new Set<T.Texture>();
  signal.addEventListener("abort", () => {
    observer.disconnect();
    cancelAnimationFrame(raf);
    clearTimeout(timeout);
    clearTimeout(hold);
    scene.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        if (o.material.map) owned.add(o.material.map);
        o.material.dispose();
        if (o instanceof T.InstancedMesh) o.dispose();
      }
    });
    owned.forEach((t) => t.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
  });
  const status = dialog.querySelector("p")!;
  const counter = dialog.querySelector("strong")!;
  const note = dialog.querySelector<HTMLElement>("[data-note]")!;
  const range = dialog.querySelector("input")!;
  const viewer = dialog.querySelector("dialog")!;
  const img = viewer.querySelector("img")!;
  const button = (name: string) =>
    dialog.querySelector<HTMLButtonElement>("[data-" + name + "]")!;
  const aspect = manifest.aspect || 0.85;
  const facade = city(scene, aspect);
  const placard = lettering(
    ["此檔期版位不同", "· 點看實拍 ·"],
    "#10182c",
    "#fd9c09",
    aspect,
  );
  const banner = lettering(["AkumaToy’s × 夢天堂"], "#c4e7f7", "#243f65", 3.4);
  owned.add(placard);
  owned.add(banner);
  const top = board(scene, 13.5 + 5.5 / aspect, 11 / aspect, placard);
  const mid = board(scene, 8.7, 3.2, banner);
  const panels: ReturnType<typeof board>[] = [];
  // Partner billboard for joint campaigns, on the apartment rooftop to the right.
  const PARTNER = { x: 20, y: 30.2, z: -3.6, width: 8 };
  const partner = board(scene, PARTNER.y, 11 / 0.9, placard);
  partner.mesh.position.set(PARTNER.x, PARTNER.y, PARTNER.z);
  partner.reveal(false, false);
  const partnerFrame = new T.Group();
  const steel = new T.MeshBasicMaterial({ color: 0x23272d });
  for (const [w, h, d, x, y, z] of [
    [PARTNER.width + 0.4, 1, 0.3, 0, 0, -0.25], // backing, scaled to board height
    [PARTNER.width, 0.35, 0.35, 0, 0, -0.4], // bottom rail
    [0.3, 1, 0.3, -PARTNER.width / 2 + 0.6, 0, -0.6], // legs, scaled below
    [0.3, 1, 0.3, PARTNER.width / 2 - 0.6, 0, -0.6],
  ]) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), steel);
    m.position.set(PARTNER.x + x, y, PARTNER.z + z);
    partnerFrame.add(m);
  }
  partnerFrame.visible = false;
  scene.add(partnerFrame);
  function placePartner(aspectRatio: number) {
    const height = PARTNER.width / aspectRatio;
    const roof = 25.3;
    const centre = roof + 1.2 + height / 2;
    partner.mesh.scale.set(PARTNER.width / 11, height / (11 / 0.9), 1);
    partner.mesh.position.y = centre;
    const [backing, rail, ...legs] = partnerFrame.children;
    backing.scale.y = height + 0.4;
    backing.position.y = centre;
    rail.position.y = centre - height / 2 - 0.2;
    for (const leg of legs) {
      leg.scale.y = 1.4;
      leg.position.y = roof + 0.7;
    }
  }
  const boards = [top, mid, partner];
  let prior: T.Texture | undefined;
  const cache = textures(
    signal,
    (t) => boards.some((b) => b.mesh.visible && b.uses(t)) || prior === t,
  );
  const arrows = [1, -1].map((direction) => {
    const shape = new T.Shape();
    shape.moveTo(-1.4, -0.6);
    shape.lineTo(0, 0.7);
    shape.lineTo(1.4, -0.6);
    shape.lineTo(1.4, 0);
    shape.lineTo(0, 1.4);
    shape.lineTo(-1.4, 0);
    const mesh = new T.Mesh(
      new T.ShapeGeometry(shape),
      new T.MeshBasicMaterial({ color: 0xfd9c09, side: T.DoubleSide }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = direction === 1 ? 0 : Math.PI;
    scene.add(mesh);
    return mesh;
  });
  const ray = new T.Raycaster();
  function hit(e: PointerEvent): number {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      view.camera,
    );
    if (
      boards.some(
        (b) =>
          b.mesh.visible &&
          ray
            .intersectObject(b.mesh)
            .some((hit) => hit.uv && hit.uv.y >= 1 - b.amount()),
      )
    )
      return 1;
    return arrows[0].visible && ray.intersectObject(arrows[0]).length
      ? 2
      : arrows[1].visible && ray.intersectObject(arrows[1]).length
        ? -2
        : 0;
  }
  function draw() {
    if (!raf && !signal.aborted) raf = requestAnimationFrame(render);
  }
  function render(time: number) {
    raf = 0;
    let moving = view.tick(time);
    for (const b of boards) if (b.tick(time)) moving = true;
    // Collapse the frame towards the same top edge as the rolling canvas.
    const amount = top.amount();
    facade.structure.visible = amount > 0;
    facade.structure.scale.set(top.mesh.scale.x, amount, 1);
    facade.structure.position.y = (13.5 + 11 / aspect) * (1 - amount);
    arrows.forEach((arrow, i) => {
      arrow.visible = i === 0 ? view.index < 2 : view.index > 0;
      arrow.position.set(i ? 1.8 : -1.8, 0.12, view.camera.position.z - 9);
    });
    renderer.render(scene, view.camera);
    if (moving) draw();
    else cache.trim();
  }
  const view = streetCamera(canvas, signal, draw, reduced, hit, photo, step);
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        matchMedia("(pointer:coarse), (max-width: 760px)").matches ? 1.5 : 2,
        Math.sqrt(2500000 / (w * h)),
      ),
    );
    renderer.setSize(w, h, false);
    view.resize();
  }
  let index = 0,
    generation = 0,
    fast = false;
  function photo() {
    stop();
    const run = runs[index];
    img.src = base + kanbanSrc(run);
    img.alt = "檔期 " + (index + 1) + " 街頭實拍";
    pressed = false;
    viewer.showModal();
  }
  // Ignore the click left over from the tap that opened the viewer; keyboard clicks have detail 0.
  let pressed = false;
  viewer.addEventListener("pointerdown", () => (pressed = true), { signal });
  viewer.addEventListener("click", (e) => {
    const target = e.target as Element;
    if (e.detail && !pressed) return;
    pressed = false;
    if (target === img) img.classList.toggle("zoomed");
    else if (target === viewer || target.closest("button")) viewer.close();
  }, { signal });
  viewer.addEventListener(
    "close",
    () => {
      img.classList.remove("zoomed");
      img.removeAttribute("src");
    },
    {
      signal,
    },
  );
  signal.addEventListener("abort", () => img.removeAttribute("src"));
  button("photo").addEventListener("click", photo, { signal });
  range.max = String(runs.length);
  async function show(n: number, final = false) {
    const token = ++generation;
    index = (n + runs.length) % runs.length;
    const run = runs[index],
      own = entries[run.id],
      // A partner run renders through its lead run so both boards appear together.
      entry = own?.pairOf ? entries[own.pairOf] ?? own : own;
    counter.textContent =
      "檔期 " + String(index + 1).padStart(2, "0") + " / " + runs.length;
    const caption = entry?.partner?.label || entry?.note || "";
    note.textContent = caption;
    note.hidden = !caption;
    range.value = String(index + 1);
    dialog.querySelectorAll("a").forEach((a) => {
      a.hidden = !run.caseSlug;
      if (run.caseSlug) a.href = base + "/works/" + run.caseSlug;
      else a.removeAttribute("href");
    });
    if (reduced && fast) return;
    if (fast)
      counter.animate(
        [
          { transform: "translateY(4px)", opacity: 0.6 },
          { transform: "translateY(0)", opacity: 1 },
        ],
        120,
      );
    facade.material.color.set(fast ? 0xfff1df : 0xffffff);
    // Reuse the lowest canvas for a single mid-board so the upper one
    // retracts in place when switching between historic layouts.
    const lift = (p: Panel) => p.lift ?? defaults[p.position].lift;
    const specs =
      entry?.slot === "custom"
        ? [...(entry.panels ?? [])].sort((a, b) => lift(a) - lift(b))
        : [];
    const maps = await Promise.all(
      specs.map((p) => cache.load(base + p.texture)),
    );
    const map =
      entry?.texture && (entry.slot === "top" || entry.slot === "mid")
        ? await cache.load(base + entry.texture)
        : undefined;
    const midMap = entry?.mid
      ? await cache.load(base + entry.mid.texture)
      : undefined;
    const fallbackMid =
      !midMap && defaultMid
        ? await cache.load(base + defaultMid.texture)
        : undefined;
    const partnerMap = entry?.partner
      ? await cache.load(base + entry.partner.texture)
      : undefined;
    if (signal.aborted || token !== generation) {
      cache.trim();
      return;
    }
    const animate = !fast && !reduced && token > 1;
    const custom = specs.length > 0 && maps.every(Boolean);
    const isMid = !!map && entry.slot === "mid";
    const centerLift = custom
      ? (lift(specs[0]) + lift(specs[specs.length - 1])) / 2
      : 0;
    view.slot(custom ? 7.04 + centerLift : isMid ? 8.7 : 20);
    while (panels.length < specs.length) {
      const panel = board(scene, 0, 1, placard);
      panel.mesh.position.z = 0.91;
      panel.reveal(false, false);
      panels.push(panel);
      boards.push(panel);
    }
    panels.forEach((panel, i) => {
      const p = specs[i],
        texture = maps[i];
      if (custom && p && texture) {
        const fallback = defaults[p.position];
        const ratio = p.widthRatio ?? fallback.widthRatio;
        panel.mesh.position.y = 7.04 + lift(p);
        panel.mesh.scale.set(ratio, (11 * ratio) / p.aspect, 1);
        panel.set(texture, animate && panel.mesh.visible);
        panel.reveal(true, animate);
      } else panel.reveal(false, animate);
    });
    if (partnerMap) {
      placePartner(entry.partner!.aspect || 0.9);
      if (partner.current() !== partnerMap)
        partner.set(partnerMap, animate && partner.amount() === 1);
    }
    partner.reveal(!!partnerMap, animate);
    partnerFrame.visible = !!partnerMap;
    top.reveal(!(custom && entry.hideTop), animate);
    mid.reveal(!custom, animate);
    if (!custom) {
      const current = isMid ? mid : top;
      const texture = map || placard;
      if (fast) prior = current.current();
      if (isMid) mid.mesh.scale.y = 11 / (entry.aspect || 11 / 3.2) / 3.2;
      else {
        // The mid banner changes with the run too; fall back to the generic banner.
        const midTexture = midMap || fallbackMid || banner;
        const midAspect = midMap
          ? entry.mid!.aspect || manifest.midAspect
          : fallbackMid
            ? defaultMid!.aspect
            : 0;
        mid.mesh.scale.y = midAspect ? 11 / midAspect / 3.2 : 1;
        if (mid.current() !== midTexture)
          mid.set(midTexture, animate && mid.amount() === 1);
      }
      // Some runs were measured with their own board ratio; widen the plane to match.
      if (!isMid)
        top.mesh.scale.x = map && entry.aspect ? entry.aspect / aspect : 1;
      current.set(
        texture,
        animate && current.amount() === 1,
        final && current.current() === texture ? prior : undefined,
      );
    }
    if (!fast) prior = undefined;
    draw();
    if (!fast)
      for (const offset of [-1, 1]) {
        const neighbor =
          entries[runs[(index + offset + runs.length) % runs.length].id];
        if (neighbor?.texture && neighbor.slot !== "legacy")
          void cache.load(base + neighbor.texture).then(cache.trim);
        if (neighbor?.mid)
          void cache.load(base + neighbor.mid.texture).then(cache.trim);
      }
  }
  function step(delta: number) {
    void show(index + delta);
  }
  function stop() {
    clearTimeout(hold);
    hold = 0;
    if (fast) {
      fast = false;
      void show(index, true);
    }
  }
  function start(delta: number) {
    if (hold) return;
    step(delta);
    function repeat() {
      fast = true;
      step(delta);
      hold = window.setTimeout(repeat, 145);
    }
    hold = window.setTimeout(repeat, 310);
  }
  for (const dir of [-1, 1]) {
    const b = button(dir === 1 ? "next" : "prev");
    b.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button === 0) {
          b.setPointerCapture(e.pointerId);
          start(dir);
        }
      },
      { signal },
    );
    b.addEventListener(
      "click",
      (e) => {
        if (!e.detail) step(dir);
      },
      { signal },
    );
    b.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
  }
  for (const type of ["pointerup", "pointercancel", "blur"])
    window.addEventListener(type, stop, { signal });
  window.addEventListener(
    "keyup",
    (e) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") stop();
    },
    { signal },
  );
  range.addEventListener("input", () => void show(Number(range.value) - 1), {
    signal,
  });
  window.addEventListener(
    "keydown",
    (e) => {
      if (viewer.open || e.altKey || e.ctrlKey || e.metaKey) return;
      const key = e.key.toLowerCase();
      switch (key) {
        case "arrowleft":
        case "arrowright": {
          const dir = key === "arrowright" ? 1 : -1;
          if (e.shiftKey) view.aim(-dir * 3);
          else if (!e.repeat) start(dir);
          break;
        }
        case "arrowup":
        case "arrowdown":
          view.aim(0, key === "arrowup" ? 3 : -3);
          break;
        case "+":
        case "=":
        case "-":
          view.aim(0, 0, key === "-" ? 1.1 : 0.91);
          break;
        case "w":
        case "pageup":
          view.move(1);
          break;
        case "s":
        case "pagedown":
          view.move(-1);
          break;
        case "r":
          view.frame();
          break;
        case "enter":
          if (
            e.target instanceof HTMLAnchorElement ||
            e.target instanceof HTMLButtonElement
          )
            return;
          photo();
          break;
        default:
          return;
      }
      e.preventDefault();
    },
    { signal },
  );
  status.textContent =
    canvas.clientHeight > canvas.clientWidth
      ? "拖曳轉頭 · 雙指縮放 · 橫放看更寬"
      : "拖曳轉頭 · 滾輪放大 · ← → 換檔期";
  timeout = window.setTimeout(() => {
    if (!status.textContent?.includes("失敗")) status.hidden = true;
  }, 3000);
  observer.observe(canvas);
  void show(0);
}
