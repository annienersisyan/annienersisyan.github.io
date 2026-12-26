/* Dithered face: a calm woman's face lying back, looking up (media/face.jpg, only the face — the head
   dissolves into the dark). Printed as 1-bit ordered-dither dots, white on black, with a slow light that
   travels over the features, a breath-like drift, a soft scan of light and a gentle film shimmer. */
function makeHead(canvas, opts = {}) {
  const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: true, alpha: true });   // premultiplied (the default): Safari on iPad/iPhone draws a non-premultiplied canvas as a white box
  if (!gl) return null;
  const vs = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
  const fs = `
precision highp float;
uniform sampler2D TX; uniform vec2 R; uniform vec2 TS; uniform float T; uniform float CELL; uniform float HOV; uniform float IN; uniform float ZOOM;
float b2(vec2 a){ a = floor(a); return fract(dot(a, vec2(.5, a.y * .75))); }
float bayer(vec2 a){ return b2(.25 * a) * .0625 + b2(.5 * a) * .25 + b2(a); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
uniform float FLIP; uniform float RL; uniform float BW; uniform float FL;
float L(vec2 uv){ return texture2D(TX, vec2(FLIP > .5 ? 1. - uv.x : uv.x, uv.y)).r; }   // FLIP mirrors the face left-right
void main(){
  vec2 cell = floor(gl_FragCoord.xy / CELL);
  vec2 cuv = (cell + .5) * CELL / R; cuv.y = 1. - cuv.y;
  vec2 uv = (cuv - .5) * ZOOM + .5;                                 // the face sits in the middle, the rest is room for the rays
  float ca = R.x / R.y, ta = TS.x / TS.y;                           // fit the picture inside the canvas
  uv = ca > ta ? vec2((uv.x - .5) * ca / ta + .5, uv.y) : vec2(uv.x, (uv.y - .5) * ta / ca + .5);
  float br = sin(T * .45);                                          // breath: a slow drift and swell
  uv = (uv - vec2(.5, .5)) / (1. + .018 * br + .03 * HOV) + vec2(.5, .5) + vec2(.004 * sin(T * .21), .003 * cos(T * .17));
  float inside = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.);
  float base = L(uv);
  vec2 e = 2.5 / TS;                                                // read the picture as a relief, let a light travel over it
  float gx = L(uv + vec2(e.x, 0.)) - L(uv - vec2(e.x, 0.)), gy = L(uv + vec2(0., e.y)) - L(uv - vec2(0., e.y));
  vec3 n = normalize(vec3(-gx * 6., gy * 6., 1.));
  float a = T * .32;
  vec3 Ld = normalize(vec3(cos(a) * .9, sin(a * .8) * .6 + .25, .75));
  float shade = mix(base * .92, base * (.72 + .5 * max(dot(n, Ld), 0.)), RL);   // RL: how much the travelling light reshapes the picture (less for a real face)
  float s = fract(T * .055) * 2.2 - .6;                             // a soft band of light scanning across, now and then
  float band = exp(-pow((uv.x * .85 + uv.y * .35 - s) / .09, 2.)) * smoothstep(.06, .3, base);
  float lum = (shade + band * BW) * (1. + .35 * HOV) * inside;
  lum = max(lum, min(FL, base * 1.15) * inside);   // FL: dark parts of the face keep some dots, but the edge still fades out softly
  float th = bayer(cell) * .94 + .035 + (hash(cell + floor(T * 8.)) - .5) * .06;
  float on = step(th, pow(lum, 1.25) * IN);
  vec2 g = fract(gl_FragCoord.xy / CELL);
  float px = CELL > 2.5 ? step(g.x, 1. - 1. / CELL) * step(g.y, 1. - 1. / CELL) : 1.;
  float al = on * px; gl_FragColor = vec4(vec3(al), al);   // white dot, colour premultiplied by its alpha
}`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(pr, n);
  const u = { R: U('R'), TS: U('TS'), T: U('T'), C: U('CELL'), H: U('HOV'), I: U('IN'), Z: U('ZOOM'), F: U('FLIP'), RL: U('RL'), BW: U('BW'), FL: U('FL') };
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  let hov = 0, hovT = 0, ready = false, tStart = 0, tw = 1, th = 1;
  const hel = opts.hoverEl || canvas; hel.addEventListener('pointerenter', () => hovT = 1); hel.addEventListener('pointerleave', () => hovT = 0);
  const img = new Image();
  img.onload = () => { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); tw = img.naturalWidth; th = img.naturalHeight; ready = true; tStart = performance.now(); requestAnimationFrame(frame); };
  const still = opts.still;
  // a live video can feed the dots instead of a still (her own face, with its little reactions)
  let vid = null, vidLive = false;
  if (opts.video && !still) {
    vid = document.createElement('video'); vid.muted = true; vid.playsInline = true; vid.preload = 'auto';
    const arm = () => { if (!opts.load || opts.load()) vid.src = opts.video; else setTimeout(arm, 600); }; arm();   // phones never show the face, so they never download its video
    // the still poster is shown first; the video replaces it only once it has really decoded a picture.
    // (A video that has not played yet can hand the graphics card an empty — white — frame on some Windows PCs.)
    if (opts.poster && (!opts.load || opts.load())) img.src = opts.poster;
    const live = () => { if (vidLive) return; vidLive = true; tw = vid.videoWidth; th = vid.videoHeight; if (!ready) { ready = true; tStart = performance.now(); requestAnimationFrame(frame); } };
    vid.addEventListener('playing', () => { if (vid.requestVideoFrameCallback) vid.requestVideoFrameCallback(live); else setTimeout(live, 120); });
    if (!opts.poster) vid.addEventListener('loadeddata', live);
  } else img.src = opts.still && opts.poster ? opts.poster : (opts.src || 'media/face.webp');
  let cw = canvas.clientWidth, ch = canvas.clientHeight;   // size kept by an observer: no layout read inside the frame
  new ResizeObserver(() => { cw = canvas.clientWidth; ch = canvas.clientHeight; }).observe(canvas);
  function frame(now) {
    if (!ready) return;
    if (opts.active && !opts.active()) { requestAnimationFrame(frame); return; }   // hidden: skip the drawing, keep the loop
    const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(cw * dpr), H = Math.round(ch * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; gl.viewport(0, 0, W, H); }
    if (vid && vidLive && vid.readyState >= 2) { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, vid); }
    hov += (hovT - hov) * .08;
    const s = (now - tStart) / 1000;
    gl.uniform2f(u.R, W, H); gl.uniform2f(u.TS, tw, th); gl.uniform1f(u.T, still ? (opts.t ?? 4) : s + 3);
    gl.uniform1f(u.C, Math.max(1, Math.round((opts.cell || 2) * dpr))); gl.uniform1f(u.H, hov); gl.uniform1f(u.Z, opts.zoom || 1); gl.uniform1f(u.F, opts.flip ? 1 : 0); gl.uniform1f(u.RL, opts.relight ?? 1); gl.uniform1f(u.BW, opts.band ?? .55); gl.uniform1f(u.FL, opts.floor ?? 0);
    gl.uniform1f(u.I, still ? 1 : Math.min(1, s / 2.4) ** 1.6);       // the dots gather in when the page opens
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!canvas.classList.contains('on')) canvas.classList.add('on');   // shown only after its first real picture: never an empty box while loading
    if (!still) requestAnimationFrame(frame);
  }
  return { video: vid };
}
