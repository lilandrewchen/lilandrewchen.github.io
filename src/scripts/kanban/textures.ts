import * as T from "three";

export function textures(
  signal: AbortSignal,
  pinned: (t: T.Texture) => boolean,
) {
  const cache = new Map<string, T.Texture>();
  const pending = new Map<string, Promise<T.Texture | undefined>>();
  function trim() {
    for (const [key, t] of cache) {
      if (cache.size <= 3) break;
      if (!pinned(t)) {
        cache.delete(key);
        t.dispose();
      }
    }
  }
  signal.addEventListener("abort", () => {
    cache.forEach((t) => t.dispose());
    cache.clear();
  });
  async function load(url: string) {
    const existing = cache.get(url);
    if (existing) {
      cache.delete(url);
      cache.set(url, existing);
      return existing;
    }
    const request = pending.get(url);
    if (request) return request;
    const promise = (async () => {
      const data = await (await fetch(url, { signal })).blob();
      const img = new Image();
      img.src = URL.createObjectURL(data);
      try {
        await img.decode();
      } finally {
        URL.revokeObjectURL(img.src);
      }
      if (signal.aborted) return;
      const t = new T.Texture(img);
      t.colorSpace = T.SRGBColorSpace;
      t.needsUpdate = true;
      cache.set(url, t);
      return t;
    })()
      .catch(() => undefined)
      .finally(() => pending.delete(url));
    pending.set(url, promise);
    return promise;
  }
  return { load, trim };
}
