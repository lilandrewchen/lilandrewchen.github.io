import * as T from "three";

export function board(
  scene: T.Scene,
  y: number,
  height: number,
  initial: T.Texture,
) {
  const uniforms = {
    before: { value: initial },
    after: { value: initial },
    reveal: { value: 1 },
    progress: { value: 1 },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec2 coord;
 void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 coord;
 uniform sampler2D before,after;
 uniform float progress,reveal;
 void main(){
 if(coord.y < 1.-reveal) discard;
 float edge=coord.y+progress*1.12-1.06;
 if(reveal<1.) edge=coord.y+reveal-1.;
 vec3 color=edge>=0.?texture2D(after,coord).rgb:texture2D(before,coord).rgb;
 color*=1.-.52*exp(-abs(edge)*85.);
 color+=.45*exp(-abs(edge-.011)*180.);
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
 }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(11, height), material);
  mesh.position.set(0, y, 0.78);
  scene.add(mesh);
  let start = 0,
    revealStart = 0,
    from = 1,
    target = 1;
  return {
    mesh,
    reveal(visible: boolean, animate: boolean) {
      const next = visible ? 1 : 0;
      if (next === target && animate) return;
      from = uniforms.reveal.value;
      target = next;
      revealStart = performance.now();
      if (!animate) uniforms.reveal.value = target;
      mesh.visible = visible || uniforms.reveal.value > 0;
    },
    amount: () => uniforms.reveal.value,
    uses: (t: T.Texture) =>
      t === uniforms.before.value || t === uniforms.after.value,
    set(texture: T.Texture, animate: boolean, previous = uniforms.after.value) {
      uniforms.before.value = animate ? previous : texture;
      uniforms.after.value = texture;
      start = performance.now();
      uniforms.progress.value = animate && texture !== previous ? 0 : 1;
    },
    current: () => uniforms.after.value,
    tick(time: number) {
      if (uniforms.reveal.value !== target) {
        uniforms.reveal.value = T.MathUtils.lerp(
          from,
          target,
          T.MathUtils.smoothstep(time, revealStart, revealStart + 620),
        );
        mesh.visible = uniforms.reveal.value > 0;
      }
      const moving = uniforms.reveal.value !== target;
      if (uniforms.progress.value === 1) return moving;
      uniforms.progress.value = T.MathUtils.smoothstep(
        time,
        start,
        start + 810,
      );
      if (uniforms.progress.value === 1)
        uniforms.before.value = uniforms.after.value;
      return moving || uniforms.progress.value < 1;
    },
  };
}
