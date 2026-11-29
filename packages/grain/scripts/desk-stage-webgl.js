// Scene vertices use the same right, down and forward axes as CSS perspective.
export function mountDesk(canvas) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: true });
  if (!gl) throw new Error("Desk view requires WebGL");
  const rendererInfo = gl.getExtension("WEBGL_debug_renderer_info");
  const software = rendererInfo && /swiftshader|llvmpipe|software/i.test(gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL));
  const shaders = [];
  const shader = (kind, source) => {
    const id = gl.createShader(kind);
    shaders.push(id);
    gl.shaderSource(id, source);
    gl.compileShader(id);
    if (!gl.getShaderParameter(id, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(id));
    return id;
  };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, `
    attribute vec3 position, normal, color;
    attribute float material;
    uniform mat4 camera;
    uniform vec2 viewport;
    uniform float perspective, unit, dim, time;
    varying vec3 tint, point;
    varying float grain;
    void main() {
      point = position;
      grain = material;
      vec3 animated = position;
      if (material > 2.5) animated.y -= (1.0 + sin(time * 1.50)) * max(0.0, -34.0 - position.y) * .018;
      vec3 model = vec3(animated.xy * unit, animated.z * unit - 38.0);
      vec4 p = camera * vec4(model, 1.0);
      float w = 1.0 - p.z / perspective;
      gl_Position = vec4(p.xy * vec2(2.0, -2.0) / viewport, w * .999 - .04, w);
      vec3 light = normalize(vec3(.57, -.66, .48));
      tint = color * (.64 + .43 * max(0.0, dot(normal, light))) * dim;
    }`));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    varying vec3 tint, point;
    varying float grain;
    void main() {
      float wood = sin(point.y * .55 + sin(point.x * .014) * 2.2) * .015
                 + sin(point.y * .16 + sin(point.x * .027)) * .025;
      float cloth = fract(sin(dot(floor(point.xy * 1.7),vec2(12.98,78.23)))*43758.54) * .05 - .025;
      float daylight = .90 + .21 * smoothstep(-580.0, 650.0, point.x);
      float floorMask = smoothstep(345.0, 360.0, point.y);
      vec2 underDesk = (point.xz - vec2(-10.0, 10.0)) / vec2(490.0, 150.0);
      vec2 underChair = (point.xz - vec2(-214.0, 135.0)) / vec2(105.0, 95.0);
      float contact = exp(-dot(underDesk, underDesk) * 2.6) * .24
                    + exp(-dot(underChair, underChair) * 2.4) * .30;
      float ray = (point.x + point.z * .53 - 365.0) / 270.0;
      float windowLight = exp(-ray * ray) * .12;
      vec3 lit = tint * (daylight + windowLight - floorMask * contact);
      gl_FragColor = vec4(lit * (1.0 + wood * (1.0 - step(1.5,grain)) * step(.5,grain)
                                     + cloth * step(1.5, grain)), 1.0);
    }`));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  for (const id of shaders) gl.deleteShader(id);

  const points = [];
  const triangle = (a, b, c, normal, color, material) => {
    for (const [i, p] of [a, b, c].entries()) {
      points.push(...p, ...(Array.isArray(normal[0]) ? normal[i] : normal), ...color, material);
    }
  };
  function surface(quad, normal, color, material = 0) {
    const [a, b, c, d] = quad;
    triangle(a, b, c, normal, color, material);
    triangle(a, c, d, normal, color, material);
  }
  function box(x, y, z, w, h, d, color, material = 0) {
    const l=x-w/2, r=x+w/2, t=y-h/2, b=y+h/2, f=z+d/2, k=z-d/2;
    for (const [face, normal] of [
      [[[l,t,f],[r,t,f],[r,b,f],[l,b,f]],[0,0,1]],
      [[[r,t,k],[l,t,k],[l,b,k],[r,b,k]],[0,0,-1]],
      [[[l,t,k],[l,t,f],[l,b,f],[l,b,k]],[-1,0,0]],
      [[[r,t,f],[r,t,k],[r,b,k],[r,b,f]],[1,0,0]],
      [[[l,t,k],[r,t,k],[r,t,f],[l,t,f]],[0,-1,0]],
      [[[l,b,f],[r,b,f],[r,b,k],[l,b,k]],[0,1,0]],
    ]) surface(face, normal, color, material);
  }
  function ellipsoid(x, y, z, rx, ry, rz, color, material = 0, shape = 1, rows = 8, columns = 16) {
    const power = (value) => Math.sign(value) * Math.abs(value) ** shape;
    const point = (latitude, longitude) => {
      const direction = [Math.cos(latitude)*Math.cos(longitude), Math.sin(latitude), Math.cos(latitude)*Math.sin(longitude)];
      return [x+rx*power(direction[0]), y+ry*power(direction[1]), z+rz*power(direction[2])];
    };
    const normal = (latitude, longitude) => [
      Math.cos(latitude) * Math.cos(longitude),
      Math.sin(latitude),
      Math.cos(latitude) * Math.sin(longitude),
    ];
    for(let row=0;row<rows;row++) for(let col=0;col<columns;col++){
      const a=Math.PI*(row/rows-.5), b=Math.PI*((row+1)/rows-.5);
      const c=2*Math.PI*col/columns, d=2*Math.PI*(col+1)/columns;
      triangle(point(a,c),point(a,d),point(b,d),[normal(a,c),normal(a,d),normal(b,d)],color,material);
      triangle(point(a,c),point(b,d),point(b,c),[normal(a,c),normal(b,d),normal(b,c)],color,material);
    }
  }
  function cone(x, y, z, top, bottom, height, color, segments = 24) {
    const rim = (a,r,dy) => [x+r*Math.cos(a),y+dy,z+r*Math.sin(a)];
    for(let i=0;i<segments;i++){
      const a=i*2*Math.PI/segments, b=(i+1)*2*Math.PI/segments, m=(a+b)/2;
      surface([rim(a,top,-height/2),rim(b,top,-height/2),rim(b,bottom,height/2),rim(a,bottom,height/2)],[Math.cos(m),-.18,Math.sin(m)],color);
      triangle([x,y-height/2,z],rim(a,top,-height/2),rim(b,top,-height/2),[0,-1,0],color,0);
    }
  }

  const plaster=[.88,.82,.72], oak=[.64,.43,.26], oakLight=[.76,.55,.34];
  const seam=[.39,.26,.17], cloth=[.59,.48,.37], cream=[.91,.86,.76];
  const metal=[.38,.34,.29], brass=[.60,.43,.23], bezel=[.78,.77,.74];
  const leaf=[.33,.43,.23], darkLeaf=[.24,.34,.17], glass=[.72,.84,.88];
  box(-110,0,-410,1940,1400,14,plaster);
  box(-780,0,-130,14,1400,570,[.78,.70,.60]);
  box(0,380,-40,1950,30,1100,[.72,.54,.38],1);
  for(let i=0;i<20;i++) box(i*86-830,364,-40,1,1,1080,[.57,.42,.31]);
  box(-90,361,144,960,6,505,[.79,.71,.55],2);
  box(-100,338,-401,1900,36,14,[.62,.48,.34],1);
  // Window frame, recessed glazing and tree volumes behind the mullions.
  box(487,-105,-401,435,485,12,oakLight,1);
  box(487,-105,-392,405,451,9,glass);
  for(let i=0;i<12;i++) {
    ellipsoid(345+i%4*84,35+Math.floor(i/4)*36,-384,61,37,9,i%3 ? leaf : darkLeaf);
  }
  for(const x of [280,487,694]) box(x,-105,-365,13,475,32,cream);
  for(const y of [-342,-184,-27,132]) box(487,y,-365,425,12,32,cream);
  box(488,145,-348,454,15,62,oakLight,1);
  for(let i=0;i<7;i++) cone(262-i*10,-91,-338,7,8,493,[.85-i*.018,.80-i*.017,.71-i*.015],10);
  // Wall cabinet and framed print.
  box(-602,-230,-380,200,250,68,oakLight,1);
  for(const x of [-650,-552]) {
    box(x,-228,-342,87,219,7,oak,1);
    ellipsoid(x+28,-226,-335,4,4,4,brass);
  }
  box(-244,-63,-390,89,119,13,oak,1);
  box(-244,-63,-382,73,102,6,cream);
  triangle([-274,-32,-377],[-250,-75,-377],[-226,-32,-377],[0,0,1],metal,0);
  triangle([-250,-32,-376],[-225,-66,-376],[-210,-32,-376],[0,0,1],leaf,0);
  // Bookshelf, bound volumes and a curled cat.
  box(-394,168,-298,221,390,31,oak,1);
  for(const x of [-507,-281]) box(x,167,-245,18,391,140,oakLight,1);
  for(const y of [-28,69,165,258,354]) box(-394,y,-241,242,15,150,oakLight,1);
  const books=[[.49,.33,.25],[.54,.57,.46],[.75,.62,.44],[.49,.49,.46],[.66,.43,.32]];
  for(let row=0;row<4;row++) for(let i=0;i<9;i++){
    const h=48+(i*17+row*13)%30;
    box(-488+i*23,61+row*96-h/2,-211,19,h,67,books[(i+row)%5],1);
    box(-488+i*23,37+row*96-h/2,-176,13,2,1,cream);
  }
  ellipsoid(-357,-50,-239,52,21,28,[.24,.21,.18],3);
  ellipsoid(-394,-49,-213,21,16,19,[.26,.23,.19],2);
  cone(-403,-63,-210,2,9,17,[.25,.21,.17],6);
  cone(-384,-62,-214,2,8,16,[.25,.21,.17],6);
  cone(-468,-47,-215,24,18,36,[.59,.42,.31],18);
  for(let i=0;i<22;i++) ellipsoid(-471+Math.sin(i*2.2)*24,-66+i*8,-194+Math.sin(i)*15,12,8,5,i%3?leaf:darkLeaf);
  // The desktop, drawer carcass, leg frame and backing rail.
  box(-22,145,18,952,24,205,oakLight,1);
  box(-40,205,-63,850,83,17,oak,1);
  for(const z of [-64,102]) box(-464,254,z,29,203,28,oak,1);
  box(-464,294,19,27,16,169,oak,1);
  box(325,253,19,236,199,184,oak,1);
  for(let i=0;i<3;i++){
    box(325,184+i*66,115,217,58,11,seam,1);
    box(325,184+i*66,122,209,53,7,oakLight,1);
    ellipsoid(325,184+i*66,128,13,4.5,4,brass);
  }
  // Real monitor housing, stand and peripherals around the DOM opening.
  box(0,0,-17,286,192,29,bezel);
  for(const x of [-133,133]) box(x,0,-2,19,189,5,bezel);
  box(0,-86,-2,280,14,5,bezel);
  box(0,87,-2,280,25,5,bezel);
  box(0,106,-24,55,53,15,bezel);
  box(0,131,-17,112,7,64,bezel);
  box(-3,128,73,224,7,47,cream);
  for(let row=0;row<4;row++) for(let i=0;i<19;i++) box(i*11-101,123,58+row*9,8,3,6,bezel);
  ellipsoid(156,127,76,18,7,23,cream);
  // Pottery and shade lamp.
  cone(228,119,61,18,15,31,[.62,.49,.36]);
  ellipsoid(245,118,61,9,10,3,[.62,.49,.36]);
  cone(294,130,-16,26,27,9,brass);
  cone(294,80,-16,4,4,96,brass,12);
  cone(294,37,-16,25,43,58,cream,28);
  for(let i=0;i<3;i++) box(375,129-i*14,24,84-i*7,13,56-i*4,books[i+1],1);
  // Upholstered chair with a four-sided curved back, seat, arms and castors.
  ellipsoid(-214,175,170,81,108,23,cloth,2,.67,18,32);
  ellipsoid(-214,263,124,98,24,81,cloth,2,.56,14,26);
  for(const x of [-307,-121]){
    ellipsoid(x,215,123,10,10,65,cloth,2,.63);
    cone(x,234,157,5,5,50,metal,12);
  }
  cone(-214,302,124,10,11,78,metal,14);
  for(let i=0;i<5;i++){
    const a=i*2*Math.PI/5;
    const x=-214+Math.cos(a)*76, z=124+Math.sin(a)*76;
    for(let j=1;j<=8;j++) ellipsoid(-214+(x+214)*j/8,343,124+(z-124)*j/8,8,5,8,metal,0,1,4,8);
    ellipsoid(x,353,z,10,11,7,metal);
  }

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
  for(const [name,size,offset] of [["position",3,0],["normal",3,3],["color",3,6],["material",1,9]]){
    const attribute=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute,size,gl.FLOAT,false,40,offset*4);
  }
  const uniform = Object.fromEntries(["camera","viewport","perspective","unit","dim","time"].map(name=>[name,gl.getUniformLocation(program,name)]));
  const vertexCount = points.length / 10;
  points.length = 0;
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(.74,.67,.57,1);
  return {
    software,
    draw(camera, width, height, unit, dim, perspective, time) {
      const ratio = software ? Math.min(devicePixelRatio, 900 / width) : Math.min(devicePixelRatio, 1.5);
      const w=Math.round(width*ratio), h=Math.round(height*ratio);
      if(canvas.width!==w || canvas.height!==h) { canvas.width=w; canvas.height=h; }
      gl.viewport(0,0,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(uniform.camera,false,camera);
      gl.uniform2f(uniform.viewport,width,height);
      gl.uniform1f(uniform.perspective,perspective);
      gl.uniform1f(uniform.unit,unit);
      gl.uniform1f(uniform.dim,dim);
      gl.uniform1f(uniform.time,time);
      gl.drawArrays(gl.TRIANGLES,0,vertexCount);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
