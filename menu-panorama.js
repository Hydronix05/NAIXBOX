/* NAIXBOX V9.2 — low-cost decorative voxel panorama.
   Draws a tiny isometric island on a 384x216 2D canvas; no Three.js or network assets. */
(() => {
  const canvas = document.getElementById("menu-panorama");
  if (!canvas) return;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const W = 384, H = 216;
  canvas.width = W;
  canvas.height = H;
  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let angle = 0;
  let last = 0;
  let frame = 0;
  let running = false;
  let width = 0, height = 0;

  const project = (x, z, y, a) => {
    const c = Math.cos(a), s = Math.sin(a);
    const rx = x * c - z * s;
    const rz = x * s + z * c;
    return [W * .5 + rx * 10.2, H * .60 + rz * 5.1 - y * 7.2];
  };
  const polygon = (points, fill, stroke) => {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = .55; ctx.stroke(); }
  };
  const cube = (x, z, y, sx, sz, sy, a, colors) => {
    const p = [
      project(x-sx/2,z-sz/2,y+sy,a), project(x+sx/2,z-sz/2,y+sy,a),
      project(x+sx/2,z+sz/2,y+sy,a), project(x-sx/2,z+sz/2,y+sy,a)
    ];
    const b = [
      project(x-sx/2,z-sz/2,y,a), project(x+sx/2,z-sz/2,y,a),
      project(x+sx/2,z+sz/2,y,a), project(x-sx/2,z+sz/2,y,a)
    ];
    polygon([p[1],p[2],b[2],b[1]], colors.right, "rgba(10,20,18,.22)");
    polygon([p[2],p[3],b[3],b[2]], colors.front, "rgba(10,20,18,.22)");
    polygon(p, colors.top, "rgba(10,20,18,.2)");
  };
  const terrain = [];
  for (let z=-6; z<=6; z++) for (let x=-6; x<=6; x++) {
    const hill = Math.max(0, 3.4 - Math.sqrt(x*x*.62 + z*z*.72));
    const ridge = Math.max(0, 1.1 - Math.abs(x+z*.35)*.22);
    const h = Math.max(1, Math.round(1 + hill + ridge*.45));
    terrain.push({x,z,h,depth:x*.7+z});
  }
  const trees = [{x:-3,z:-2},{x:3,z:-3},{x:4,z:2},{x:-4,z:3},{x:1,z:4}];

  function draw(time) {
    const sky = ctx.createLinearGradient(0,0,0,H);
    sky.addColorStop(0,"#739bb2"); sky.addColorStop(.58,"#b8c6bd"); sky.addColorStop(1,"#536c68");
    ctx.fillStyle = sky; ctx.fillRect(0,0,W,H);

    // Soft distant hills and a small sun keep the scene calm and uncluttered.
    ctx.fillStyle = "rgba(224,235,218,.5)";
    ctx.beginPath(); ctx.arc(310,43,17,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = "#718f88";
    ctx.beginPath(); ctx.moveTo(0,112); ctx.lineTo(42,76); ctx.lineTo(88,112); ctx.lineTo(144,69); ctx.lineTo(207,116); ctx.lineTo(276,82); ctx.lineTo(384,119); ctx.lineTo(384,180); ctx.lineTo(0,180); ctx.fill();

    const a = angle;
    // Ground shadow.
    ctx.fillStyle = "rgba(8,18,17,.28)";
    ctx.beginPath(); ctx.ellipse(W/2,H*.69,105,29,0,0,Math.PI*2); ctx.fill();

    const objects = terrain.map(t=>({depth:t.depth,draw:()=>cube(t.x,t.z,0,1,1,t.h,a,{
      top:t.h>3?"#77a85d":"#79a95d", right:"#805d3e", front:"#694d38"
    })}));
    for (const t of trees) {
      const depth=t.x*.7+t.z;
      objects.push({depth:depth+.02,draw:()=>{
        cube(t.x,t.z,2.2,.22,.22,2.2,a,{top:"#9a7048",right:"#765239",front:"#62452f"});
        cube(t.x,t.z,3.3,1.15,1.05,1.1,a,{top:"#5e9560",right:"#376f4d",front:"#427e50"});
        cube(t.x-.12,t.z-.08,3.85,.72,.7,.72,a,{top:"#76a968",right:"#4d8655",front:"#5c955e"});
      }});
    }
    objects.sort((p,q)=>p.depth-q.depth);
    for (const item of objects) item.draw();

    // Subtle drifting clouds.
    const drift = (time/9000)%460;
    ctx.fillStyle = "rgba(242,246,237,.48)";
    for (let i=0;i<3;i++) {
      const x=((i*155+drift)%460)-40, y=31+i*13;
      ctx.fillRect(x,y,27,4); ctx.fillRect(x+7,y-4,16,4); ctx.fillRect(x+18,y+4,13,3);
    }
    const shade=ctx.createLinearGradient(0,0,0,H);
    shade.addColorStop(0,"rgba(9,16,23,.08)");
    shade.addColorStop(.62,"rgba(9,16,23,.10)");
    shade.addColorStop(1,"rgba(5,10,14,.62)");
    ctx.fillStyle=shade; ctx.fillRect(0,0,W,H);
  }

  function resize() {
    const rect=canvas.getBoundingClientRect();
    width=rect.width; height=rect.height;
    if (!width || !height) return;
  }
  function tick(time) {
    if (!running) return;
    frame=requestAnimationFrame(tick);
    if (time-last < 90) return; // cap the decorative scene at about 11 fps
    const delta=last ? Math.min(200,time-last) : 90;
    last=time;
    if (!reducedMotion) angle += delta*.000055;
    draw(time);
  }
  function start() {
    if (running) return;
    running=true; last=0; resize(); draw(0);
    frame=requestAnimationFrame(tick);
  }
  function stop() {
    running=false;
    if (frame) cancelAnimationFrame(frame);
    frame=0;
  }
  const menu=document.getElementById("menu-screen");
  const observer = menu ? new MutationObserver(() => {
    if (menu.classList.contains("hidden")) stop();
    else start();
  }) : null;
  if (observer && menu) observer.observe(menu,{attributes:true,attributeFilter:["class"]});
  window.addEventListener("resize",resize,{passive:true});
  document.addEventListener("visibilitychange",()=>document.hidden?stop():(!menu?.classList.contains("hidden")&&start()));
  if (menu && !menu.classList.contains("hidden")) start();
  window.addEventListener("pagehide",stop,{once:true});
})();