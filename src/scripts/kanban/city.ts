import * as T from "three";

export function lettering(
  lines: string[],
  bg: string,
  ink: string,
  aspect: number,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = Math.round(1024 / aspect);
  const c = canvas.getContext("2d")!;
  c.fillStyle = bg;
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.strokeStyle = ink;
  c.lineWidth = 5;
  c.strokeRect(12, 12, 1000, canvas.height - 24);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = ink;
  const gap = canvas.height / (lines.length + 1);
  lines.forEach((line, i) => {
    c.font =
      "900 " +
      Math.min(165, gap * 0.85, canvas.height * 0.74) +
      "px sans-serif";
    c.fillText(line, 512, gap * (i + 1), 920);
  });
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function city(scene: T.Scene, aspect: number) {
  const sky = new T.Mesh(
    new T.SphereGeometry(260, 32, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v; void main(){v=position-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 v; void main(){
 vec3 d=normalize(v);
 vec3 col=mix(vec3(.94,.94,.92),vec3(.59,.69,.81),smoothstep(-.08,.8,d.y));
 col+=.04*sin(13.*d.y+3.*d.x)*sin(5.*d.x);
 gl_FragColor=vec4(col,1.);}`,
    }),
  );
  scene.add(sky);
  scene.fog = new T.FogExp2(0xdce3ec, 0.004);
  let boxes: [T.Matrix4, T.Color][] = [];
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    angle = 0,
    yaw = 0,
  ) {
    const mat = new T.Matrix4()
      .makeRotationY(yaw)
      .multiply(new T.Matrix4().makeRotationZ(angle))
      .scale(new T.Vector3(w, h, d))
      .setPosition(x, y, z);
    boxes.push([mat, new T.Color(color)]);
  }
  // One indexed mesh for fixed signs. Leave a gutter around each atlas cell.
  const atlas = document.createElement("canvas");
  atlas.width = atlas.height = 2048;
  const ctx = atlas.getContext("2d")!;
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  let ax = 0,
    ay = 0,
    row = 0;
  function sign(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    label: string,
    bg: string,
    ink = "#fff3d5",
  ) {
    const vertical = w < h,
      W = vertical ? 96 : 640,
      H = vertical ? 512 : Math.min(256, Math.round((W * h) / w));
    if (ax + W + 16 > atlas.width) {
      ay += row;
      ax = row = 0;
    }
    row = Math.max(row, H + 16);
    ctx.save();
    ctx.translate(ax + 8, ay + 8);
    ctx.fillStyle = bg;
    ctx.fillRect(-8, -8, W + 16, H + 16);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold " + Math.floor(vertical ? 68 : H * 0.69) + "px sans-serif";
    ctx.fillStyle = ink;
    if (vertical)
      [...label].forEach((ch, i) =>
        ctx.fillText(ch, W / 2, (H * (i + 0.5)) / label.length),
      );
    else if (label === "郵 局") {
      ctx.fillText(label, 400, H / 2, 390);
      ctx.strokeStyle = "#b63240";
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(113, H / 2, H * 0.31, 0, Math.PI * 2);
      ctx.stroke();
      for (const dy of [-20, 20]) ctx.strokeRect(78, H / 2 + dy, 70, 1);
    } else ctx.fillText(label, W / 2, H / 2, W * 0.91);
    ctx.restore();
    const n = positions.length / 3;
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      positions.push(x + (u - 0.5) * w, y + (v - 0.5) * h, z);
      uv.push((ax + 8 + u * W) / 2048, 1 - (ay + 8 + (1 - v) * H) / 2048);
    }
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    ax += W + 16;
  }
  let seed = 98;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const steel = 0x232435,
    glass = 0x152037,
    trim = 0x958e91;
  // Low skyline beyond the intersection.
  for (let i = -12; i <= 12; i++) {
    const h = 4 + random() * 8;
    box(i * 12, h / 2, -52, 12, h, 16, 0x89949d);
  }
  for (const i of [-1, 0]) {
    const post = i === -1,
      x = i * 12;
    const h = post ? 17 : 24;
    box(x, h / 2, -6, 11, h, 12, post ? 0x97877c : 0x995842);
    box(x, h + 0.12, -6, 11.3, 0.24, 12.3, trim);
    if (post) {
      // Three barred window bands between continuous concrete fins.
      box(x, 10, 0.06, 10.7, 12, 0.15, 0x775341);
      for (const y of [6.4, 10.1, 13.8]) {
        box(x, y, 0.18, 10.6, 2.24, 0.14, glass);
        for (let j = -20; j <= 20; j++) {
          box(x + j * 0.25, y, 0.29, 0.04, 2.2, 0.06, 0xb9af9f);
          box(
            x + j * 0.25,
            y,
            0.31,
            0.035,
            2.22,
            0.04,
            trim,
            j % 2 ? 0.11 : -0.11,
          );
        }
        box(x, y + 0.5, 0.34, 10.7, 0.085, 0.07, trim);
      }
      for (let j = -5; j <= 5; j++)
        box(x + j * 1.06, 10, 0.45, 0.16, 12, 0.72, 0xcebeaa);
      box(x, 16.45, 0.38, 11.3, 1.45, 1.2, 0xb8aa9d);
      box(x, 4.15, 1, 11, 0.25, 2.5, 0x15864f);
      sign(x - 3.65, 3.8, 2.28, 3.7, 1.25, "郵 局", "#f2f1ea", "#177957");
      sign(
        x + 1.85,
        3.8,
        2.28,
        7.3,
        1.25,
        "POST            ",
        "#098755",
        "#ffffff",
      );
      sign(x, 2.92, 1.75, 5, 0.48, "歡 迎 光 臨", "#ba3337");
      for (const side of [-1, 1]) {
        const a = x + 3.6 + side * 0.5;
        box(a, 1.24, 0.65, 0.95, 2.42, 0.65, 0xede9da);
        box(a, 1.32, 1, 0.77, 0.78, 0.1, steel);
        box(a, 1.42, 1.06, 0.53, 0.36, 0.04, 0x86bfc6);
        box(a, 0.56, 1, 0.87, 0.7, 0.12, 0x128550);
        const b = x - 3.9 + side * 0.43;
        box(b, 0.48, 3.5, 0.16, 0.94, 0.16, steel);
        box(b, 1.06, 3.5, 0.67, 0.86, 0.53, side < 0 ? 0x007e58 : 0xcc3130);
        box(b, 1.29, 3.78, 0.5, 0.09, 0.05, steel);
        box(b, 1.06, 3.78, 0.35, 0.13, 0.05, 0xf4efe0);
        box(x + side * 0.75, 1.36, 0.42, 1.44, 2.65, 0.11, 0x49636a);
        box(x + side * 0.16, 1.32, 0.52, 0.06, 0.62, 0.09, trim);
      }
    } else {
      for (let y = 5.6; y < 24; y += 3) {
        for (const side of [-1, 1]) {
          box(side * 2.3, y, 0.12, 2, 1.9, 0.25, 0xd8c6b3);
          box(side * 2.3, y, 0.27, 1.79, 1.71, 0.09, glass);
          box(side * 2.3, y, 0.35, 0.06, 1.72, 0.1, trim);
          box(side * 5.54, y, -5, 0.1, 1.65, 8, glass);
          for (let j = 0; j < 17; j++)
            box(side * 5.62, y, -1 - j * 0.49, 0.1, 1.7, 0.05, trim);
          if (side < 0) continue;
          for (const z of [-3, -7]) {
            box(side * 5.89, y - 0.68, z, 0.78, 0.76, 1.12, 0xccc5b8);
            box(side * 6.3, y - 0.68, z, 0.07, 0.52, 0.76, steel);
            for (let k = -1; k <= 1; k++)
              box(side * 6.35, y - 0.68 + k * 0.14, z, 0.04, 0.04, 0.76, trim);
          }
        }
      }
      for (let j = 0; j < 16; j++)
        box(0, 10.42 + j * 0.19, 0.025, 10.99, 0.015, 0.06, 0x794435);
      for (const dx of [-3.2, -1.4, 1.4, 3.2])
        box(dx, 15.35, 0.23, 0.14, 17, 0.12, 0xd9ae87);
      box(0, 24.85, -4, 9, 1.7, 6, 0x71615a);
      for (const a of [-4, 2.8]) {
        box(a, 26, -3, 0.06, 3.6, 0.06, steel);
        for (const y of [27, 27.5]) box(a, y, -3, 0.94, 0.04, 0.06, steel);
      }
    }
    box(x, 1.95, 0.12, 10.6, 3.9, 0.26, glass);
    for (let j = -4; j <= 4; j++) box(x + j, 1.9, 0.29, 0.08, 3.8, 0.15, trim);
    for (const dx of [-5, 5]) {
      box(x + dx, 2, 1, 0.54, 4, 0.55, post ? 0x854538 : 0xae2333);
      if (!post) sign(dx, 1.96, 1.31, 0.6, 3.88, "新光華商場", "#bd2935");
    }
  }
  sign(0, 4.68, 1.1, 11, 1.46, "新 光 華 商 場", "#c91e32");
  sign(0, 6.24, 1, 11, 1.6, "情 趣 夢 天 堂  Toys", "#09599d");
  // Recessed metal addition across the alley.
  box(10, 5, -7, 6.6, 10, 12, 0xae7957);
  box(10, 11.5, -7.5, 6.4, 3, 12, 0x882d38);
  for (let j = -16; j <= 16; j++)
    box(10 + j * 0.19, 11.5, -1.44, 0.055, 3, 0.13, 0xb74944);
  box(10, 13.04, -7.5, 6.8, 0.16, 12.6, trim);
  for (const y of [2, 5.6, 8.6, 11.6]) {
    const w = y > 10 ? 1.4 : 5.8,
      z = y > 10 ? -1.3 : -0.8;
    box(10, y, z, w, 2, 0.22, 0xd3cbbb);
    box(10, y, z + 0.16, w - 0.22, 1.76, 0.12, y > 10 ? glass : 0x416764);
    for (let j = -2; j <= 2; j++)
      box(10 + (j * w) / 5, y, z + 0.25, 0.06, 1.8, 0.1, trim);
  }
  box(10, 3.55, 0.1, 6.8, 0.24, 3, 0xd2b697);
  // Weathered apartment. Short tangent segments form scalloped upper rails.
  function pot(x: number, y: number, z: number) {
    box(x, y, z, 0.44, 0.34, 0.42, random() < 0.5 ? 0xb06342 : 0xc59d7e);
    box(x, y + 0.3, z, 0.55, 0.34, 0.54, 0x416337);
    box(
      x + 0.12,
      y + 0.51,
      z,
      0.33,
      0.28 + random() * 0.38,
      0.36,
      0x688945,
      0.35,
    );
  }
  box(20, 12, -7, 12.8, 24, 12, 0x817f73);
  box(21, 24.65, -6, 8, 1.3, 8, 0xaca591);
  box(20, 1.9, -0.9, 12.4, 3.7, 0.3, glass);
  box(20, 3.38, 0.6, 13, 0.26, 3.6, 0xd3965f);
  for (let i = 0; i < 7; i++) {
    const y = 3.55 + i * 2.91;
    box(20, y + 1.37, -0.93, 12.2, 2.31, 0.18, 0x293840);
    for (let j = -5; j <= 5; j++)
      box(20 + j * 1.08, y + 1.38, -0.79, 0.09, 2.33, 0.14, trim);
    box(20, y, -0.08, 12.88, 0.27, 2.1, 0xb8b09f);
    box(20, y + 1.84, -0.65, 12.34, 0.13, 0.45, 0x656659);
    for (let j = 0; j < 36; j++) {
      const x = 13.7 + j * 0.36,
        phase = ((j + 0.5) * Math.PI) / 6;
      const z = i >= 5 ? 1.25 - 0.35 * Math.cos(phase) : 1;
      if (i >= 5) box(x, y + 0.36, z - 0.57, 0.39, 1.01, 1.22, 0xb2ad9e);
      else box(x, y + 0.57, z, 0.045, 1.13, 0.06, 0xc6c3b9);
      box(
        x,
        y + 1.12,
        z,
        0.43,
        0.09,
        0.12,
        0x908e82,
        0,
        i >= 5 ? -0.47 * Math.sin(phase) : 0,
      );
      if (j % 4 === 1) pot(x, y + 1.27, z);
    }
    for (const x of [14.5 + (i % 3), 25 - (i % 2)]) {
      box(x, y + 1.64, 0.65, 1.09, 0.72, 0.63, 0xd6d0bd);
      box(x - 0.16, y + 1.64, 0.99, 0.57, 0.52, 0.08, 0x485051);
      for (let k = -1; k <= 1; k++)
        box(x - 0.16, y + 1.64 + k * 0.14, 1.04, 0.56, 0.04, 0.04, trim);
    }
  }
  // Low market hall with a ridged green eave and folded blue curtains.
  box(42, 2.53, -5, 30, 5, 12, 0x988678);
  box(42, 5.13, -4, 30.6, 0.39, 13, 0x235a49);
  for (let i = 0; i < 120; i++)
    box(27 + i * 0.25, 5.35, 1.5, 0.17, 0.21, 2.1, 0x417861);
  sign(
    42,
    4.26,
    2.19,
    29.9,
    1.32,
    "光 華 玉 市     Guanghua Jade Market",
    "#c8bfae",
    "#724b43",
  );
  box(42, 3.54, 1.6, 30.4, 0.15, 2.2, trim);
  for (let i = 0; i < 6; i++) {
    const x = 29.5 + 5 * i;
    sign(
      x,
      1.93,
      1.91,
      4.95,
      3.05,
      "觀 光 玉 市",
      i % 2 ? "#315a78" : "#375f80",
      "#d7d3bd",
    );
    for (const dx of [-2.38, -2.23, 2.32])
      box(x + dx, 1.96, 1.95, 0.1, 3.1, 0.12, 0x254962);
  }
  for (let x = 16; x < 57; x += 2.8) {
    box(x, 0.45, 4, 2, 0.86, 1.23, 0xb6b5a8);
    box(x, 1.35, 4, 0.14, 1.35, 0.15, 0x634739);
    for (let j = -1; j <= 1; j++)
      box(
        x + j * 0.54,
        1.87 + random() * 0.85,
        4,
        0.94,
        0.9,
        1,
        random() < 0.5 ? 0x486638 : 0x678b41,
        j * 0.35,
      );
  }
  box(39, 7, -15, 15, 14, 10, 0x928d7d);
  for (let y = 6; y < 14; y += 3) box(39, y, -9.9, 14, 1.56, 0.25, glass);
  box(39, 16, -10, 15.4, 6.5, 0.5, steel);
  sign(39, 17.48, -9.72, 15, 3, "大 安 門 牌", "#b53b45", "#ffe2a3");
  sign(39, 14.42, -9.72, 15, 3.15, "置 產 護 國 神 山", "#b53b45");
  box(58, 16, -32, 23, 32, 16, 0xe3e5e2);
  for (let y = 5; y < 32; y += 3) box(56, y, -23.9, 18, 1.85, 0.27, 0x566878);
  for (let j = 0; j < 6; j++)
    box(47 + j * 3.6, 16, -23.63, 0.44, 32, 0.5, 0xeff0ed);
  const shops = ["原 價 屋", "DON DON DONKI", "光華國際電子廣場"];
  for (let x = 63; x < 129; x += 12) {
    const shop = shops[(x - 63) / 12];
    if (shop) sign(x, 3.45, 0.2, 10.7, 1.45, shop, "#243456");
    const h = 10 + random() * 6;
    box(x, h / 2, -7, 12, h, 12, 0x917d72);
    for (let y = 2; y < h; y += 3) box(x, y, -0.93, 11, 1.78, 0.23, glass);
  }
  const street = boxes;
  boxes = [];
  const height = 11 / aspect;
  box(0, 13.5 + height / 2, 0.3, 11.35, height + 0.36, 0.64, steel);

  for (let x = -5; x <= 5; x++) {
    box(x, 13.5 + height, 0.2, 0.075, 1.55, 0.1, steel);
    if (x % 2 === 0) {
      box(x, 13.94 + height, 0.93, 0.1, 0.11, 1.66, steel);
      box(x, 13.9 + height, 1.74, 0.56, 0.18, 0.22, 0xffebae);
    }
  }
  box(0, 14.24 + height, 0.2, 10, 0.08, 0.1, steel);
  const rig = boxes;
  boxes = street;
  for (let i = 0; i < 3; i++) {
    const points = [
      [-6, 12],
      [0, 10.5],
      [5, 12],
    ].map(([x, y]) => new T.Vector3(x, y + i * 0.17, 0.54));
    scene.add(
      new T.Mesh(
        new T.TubeGeometry(new T.CatmullRomCurve3(points), 20, 0.032, 4),
        new T.MeshBasicMaterial({ color: steel }),
      ),
    );
  }
  // Asphalt, curbs, crossing, lane markings and street furniture
  box(0, -0.28, 26, 400, 0.4, 280, 0x222439);
  for (const z of [2, 50]) {
    box(0, -0.04, z, 360, 0.14, 6, 0x666378);
    box(0, 0.04, z === 2 ? 5 : 47, 360, 0.1, 0.15, 0xb73a4b);
  }
  box(0, -0.02, 9.5, 12, 0.12, 9, 0x666378);
  box(0, 0.04, 14, 12, 0.1, 0.15, 0xb73a4b);
  for (let z = 15; z < 47; z += 1.25)
    box(0, -0.055, z, 5, 0.03, 0.68, 0xbcb3ac);
  for (let x = -90; x <= 90; x += 7) {
    if (!x) continue;
    for (const z of [13, 20, 31, 38]) box(x, -0.05, z, 3, 0.04, 0.15, 0x888599);
  }
  for (const side of [-1, 1]) {
    const x = side * 77;
    box(x, 0.16, 26, 146, 0.48, 1.7, trim);
    box(side < 0 ? x : 90, 0.55, 26, side < 0 ? 145 : 119, 0.46, 1.3, 0x364c48);
    for (const z of [24.9, 27.1]) box(x, -0.05, z, 146, 0.04, 0.12, 0xf1af49);
  }
  // Parapet and dark longitudinal beams follow the ramp into the distance.
  for (let j = -12; j <= 18; j++) {
    const t = j * 0.064,
      x = -25 - 65 * (1 - Math.cos(t)),
      z = 4 + 65 * Math.sin(t);
    function segment(
      offset: number,
      y: number,
      w: number,
      h: number,
      color: number,
    ) {
      box(
        x + offset * Math.cos(t),
        y,
        z + offset * Math.sin(t),
        w,
        h,
        4.85,
        color,
        0,
        -t,
      );
    }
    segment(0, 10.4, 10, 0.86, 0x999993);
    segment(4.81, 11.47, 0.4, 1.35, 0xbabbb6);
    segment(4.99, 12.17, 0.33, 0.13, 0xe2ded5);
    for (const dx of [-4, -2, 0, 2, 4]) segment(dx, 9.45, 0.7, 1.16, 0x777975);
    if (j % 4 === 0) {
      box(x, 4.3, z, 2, 8.6, 2, 0xaaa8a1);
      box(x, 8.47, z, 9, 0.92, 2.2, 0x94968f, 0, -t);
    }
  }
  // Median platform leaves the crossing and the B camera clear.
  box(17, 0.29, 26, 26, 0.61, 3.2, 0xa6a395);
  box(17, 2.96, 26, 26, 0.18, 3.44, 0xc9c8b6);
  for (const z of [24.35, 27.65]) box(17, 2.79, z, 26, 0.17, 0.14, 0x827e71);
  for (let x = 5; x <= 29; x += 3) {
    box(x, 1.75, 25, 0.14, 2.38, 0.16, 0xd6cdba);
    box(x, 2.8, 26, 0.15, 0.16, 3.34, 0x938e81);
    if (x === 29) continue;
    box(x + 1.5, 1.07, 26.66, 2.64, 0.12, 0.58, 0x555457);
    box(x + 1.5, 1.44, 26.4, 2.64, 0.36, 0.1, 0x676662);
    for (const dx of [0.46, 2.54])
      box(x + dx, 0.83, 26.66, 0.11, 0.52, 0.5, steel);
  }
  // Parked scooters, viewed diagonally from the crossing.
  const wheels = [];
  for (const side of [-1, 1])
    for (let i = 0; i < 12; i++) {
      const x = side * (3.5 + i * 1.05),
        paint = [0x982937, 0x39486c, 0xd6cabe, steel][i % 4];
      for (const end of [-1, 1]) {
        wheels.push(new T.Vector3(x + end * 0.24, 0.29, 6 + end * 0.58));
        box(x + end * 0.28, 1.26, 5.5, 0.07, 0.4, 0.06, trim);
        box(x + end * 0.28, 1.47, 5.5, 0.18, 0.12, 0.09, steel);
      }
      box(x, 0.44, 6, 0.46, 0.18, 1.23, steel);
      box(x + 0.18, 0.64, 6.36, 0.58, 0.45, 0.89, paint);
      box(x + 0.18, 0.91, 6.34, 0.56, 0.15, 0.83, steel);
      box(x + 0.18, 0.71, 6.82, 0.34, 0.13, 0.06, 0xff5443);
      box(x + 0.18, 0.49, 6.83, 0.3, 0.15, 0.05, 0xece0ce);
      box(x - 0.19, 0.78, 5.53, 0.43, 0.79, 0.26, paint);
      box(x, 1.17, 5.5, 0.79, 0.08, 0.12, steel);
    }
  const tires = new T.InstancedMesh(
    new T.CylinderGeometry(0.26, 0.26, 0.17, 10),
    new T.MeshBasicMaterial({ color: 0x101121 }),
    wheels.length,
  );
  wheels.forEach((v, i) =>
    tires.setMatrixAt(
      i,
      new T.Matrix4().makeRotationZ(Math.PI / 2).setPosition(v),
    ),
  );
  scene.add(tires);
  for (let x = -88; x <= 88; x += 16) {
    box(x, 4, 4, 0.17, 8, 0.17, steel);
    box(x, 8, 4, 2.6, 0.15, 0.4, steel);
    box(x, 7.88, 4, 2.4, 0.12, 0.32, 0xffefa6);
    box(x, 0.36, 4, 0.42, 0.72, 0.42, trim);
  }
  sign(-8, 6.5, 4.25, 4, 0.95, "新生北路一段", "#007568");
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const map = new T.CanvasTexture(atlas);
  map.colorSpace = T.SRGBColorSpace;
  scene.add(new T.Mesh(geometry, new T.MeshBasicMaterial({ map })));
  const cube = new T.BoxGeometry();
  const colors = [];
  const normals = cube.getAttribute("normal");
  for (let i = 0; i < normals.count; i++) {
    const light = normals.getY(i) > 0 ? 1.6 : normals.getZ(i) > 0 ? 1 : 0.45;
    colors.push(light, light, light);
  }
  cube.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  function batch(parts: typeof boxes) {
    const blocks = new T.InstancedMesh(
      cube,
      new T.MeshBasicMaterial({ vertexColors: true }),
      parts.length,
    );
    parts.forEach(([m, c], i) => {
      blocks.setMatrixAt(i, m);
      blocks.setColorAt(i, c);
    });
    scene.add(blocks);
    return blocks;
  }
  const structure = batch(rig);
  return { material: batch(street).material, structure };
}
