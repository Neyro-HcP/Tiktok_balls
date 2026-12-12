(() => {
"use strict";
const canvas=document.getElementById("world"),ctx=canvas.getContext("2d",{alpha:false});
const $=id=>document.getElementById(id);
const TOTAL=9000,R=6.1,W=1200,H=5900,G=980;
const colors=["#ff477e","#25d9d0","#ffc857","#a78bfa","#73d69a","#ff9f43","#67a9ff","#f1f5f9"];
const rand=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const names=["pixel","shadow","neon","bublik","cat","star","fox","ghost","mango","user"];
let balls=[],logs=[],pins=[],paddles=[],platforms=[],running=false,paused=false,finished=false,elapsed=0,last=0,raf=0,acc=0;
let cam={x:W/2,y:300,zoom:.65},drag=null,mode="free",speed=1,selected=null;
let grid=new Map(),cell=R*2.35;
function buildTower(){
 pins=[];paddles=[];platforms=[];
 // Wide rolling decks create several alternating routes through the tower.
 for(let level=0;level<9;level++){
  const y=390+level*570,shift=level%2?170:0;
  const decks=level%2?[[55,420],[500,1145]]:[[55,700],[780,1145]];
  for(const [x1,x2] of decks)platforms.push({x1:x1+shift*.15,x2:x2+shift*.15,y:y+rand(-8,8),slope:level%2?.018:-.018});
  // Short side ramps feed balls toward the next open lane.
  platforms.push({x1:level%2?80:820,x2:level%2?340:1120,y:y+115,slope:level%2?-.11:.11});
 }
 // staggered pin fields guide the crowd through a tall pachinko tower
 for(let level=0;level<11;level++){
  const y=520+level*405;
  for(let row=0;row<3;row++){
   const py=y+row*58;
   for(let col=0;col<13;col++){
    const x=75+col*69+(row%2)*34;
    if(x>W-45)continue;
    pins.push({x,y:py,r:7+(level%3===0?1:0)});
   }
  }
  paddles.push({y:y+205,len:rand(340,520),angle:rand(-.25,.25),phase:rand(0,6),dir:level%2?1:-1,thick:13});
 }
}
function makeBalls(){
 balls=new Array(TOTAL);
 for(let i=0;i<TOTAL;i++){
  const col=i%72,row=Math.floor(i/72);
  balls[i]={id:i,name:names[i%names.length]+"_"+(1000+i),uid:"UC"+(i+1).toString(36).toUpperCase().padStart(20,"0"),x:45+col*15.5+rand(-.8,.8),y:80+row*13.2,vx:rand(-8,8),vy:rand(-3,3),r:R,color:colors[i%colors.length],alive:true};
 }
 logs=[];renderLogs();renderTop();updateStats();
}
function size(){return {w:canvas.clientWidth,h:canvas.clientHeight};}
function screenToWorld(x,y){const s=size();return {x:(x-s.w/2)/cam.zoom+cam.x,y:(y-s.h/2)/cam.zoom+cam.y};}
function draw(){
 const s=size();ctx.fillStyle="#090d15";ctx.fillRect(0,0,s.w,s.h);
 ctx.save();ctx.translate(s.w/2-cam.x*cam.zoom,s.h/2-cam.y*cam.zoom);ctx.scale(cam.zoom,cam.zoom);
 // tower frame
 ctx.fillStyle="#111a28";ctx.fillRect(0,0,W,H);
 ctx.strokeStyle="#263449";ctx.lineWidth=2;ctx.strokeRect(22,0,W-44,H);
 ctx.strokeStyle="#1c2a3c";ctx.lineWidth=1;
 for(let y=0;y<H;y+=100){ctx.beginPath();ctx.moveTo(24,y);ctx.lineTo(W-24,y);ctx.stroke();}
 // Broad, slightly sloped decks: balls can roll along them before choosing a gap.
 for(const p of platforms){
  const y1=p.y-p.slope*(p.x2-p.x1)/2,y2=p.y+p.slope*(p.x2-p.x1)/2;
  ctx.save();ctx.lineCap="round";ctx.shadowColor="#31c7ff";ctx.shadowBlur=13;ctx.strokeStyle="#238bb8";ctx.lineWidth=18;ctx.beginPath();ctx.moveTo(p.x1,y1);ctx.lineTo(p.x2,y2);ctx.stroke();ctx.shadowBlur=0;ctx.strokeStyle="#a6efff";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(p.x1,y1-3);ctx.lineTo(p.x2,y2-3);ctx.stroke();ctx.restore();
 }
 // rails and moving paddles
 for(const p of paddles){
  ctx.save();ctx.translate(W/2,p.y);ctx.rotate(p.angle);
  ctx.shadowColor="#20d9d2";ctx.shadowBlur=14;ctx.fillStyle="#25d9d0";ctx.fillRect(-p.len/2,-p.thick/2,p.len,p.thick);
  ctx.fillStyle="#b6fffb";ctx.fillRect(-p.len/2,-2,p.len,3);ctx.restore();
 }
 for(const p of pins){ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fillStyle="#344b68";ctx.fill();ctx.strokeStyle="#7eabc9";ctx.lineWidth=1.5;ctx.stroke();}
 // finish funnel
 ctx.fillStyle="#ff477e";ctx.fillRect(W/2-145,H-115,290,18);
 ctx.fillStyle="#ff477e";ctx.font="bold 24px system-ui";ctx.textAlign="center";ctx.fillText("FINISH",W/2,H-135);
 const a=screenToWorld(0,0),b=screenToWorld(s.w,s.h);
 const visible=balls.filter(ball=>ball.alive&&ball.x>=a.x-18&&ball.x<=b.x+18&&ball.y>=a.y-18&&ball.y<=b.y+18);
 for(const color of colors){
  ctx.beginPath();
  for(const ball of visible)if(ball.color===color){ctx.moveTo(ball.x+R,ball.y);ctx.arc(ball.x,ball.y,R,0,Math.PI*2);}
  ctx.fillStyle=color;ctx.fill();
 }
 ctx.strokeStyle="#ffffffaa";ctx.lineWidth=1.2;ctx.beginPath();
 for(const ball of visible){ctx.moveTo(ball.x+R,ball.y);ctx.arc(ball.x,ball.y,R,0,Math.PI*2);}
 ctx.stroke();
 // Avatar initials remain legible when zoomed in; skip text at overview zoom for speed.
 if(cam.zoom>.78){ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="bold 7px system-ui";ctx.fillStyle="#101827";
  for(const ball of visible){ctx.fillText(ball.name[0].toUpperCase(),ball.x,ball.y+.3);}
 }
 // At close zoom, show a compact avatar badge and readable nickname above each visible ball.
 if(cam.zoom>1.18){ctx.textAlign="left";ctx.textBaseline="middle";ctx.font="bold 10px system-ui";
  for(const ball of visible){ctx.fillStyle="#fff";ctx.strokeStyle="#07111d";ctx.lineWidth=3;ctx.strokeText(ball.name,ball.x+R+4,ball.y-10);ctx.fillText(ball.name,ball.x+R+4,ball.y-10);}
 }
 ctx.restore();
 $("zoomLabel").textContent=Math.round(cam.zoom*100)+"%";
 $("cameraLabel").textContent="КАМЕРА · "+(mode==="free"?"СВОБОДНАЯ":mode==="all"?"ВСЯ БАШНЯ":"ПАДЕНИЕ");
}
function addLog(b,reason){logs.unshift({name:b.name,uid:b.uid,reason,time:elapsed,x:b.x,y:b.y,color:b.color});if(logs.length>9000)logs.pop();}
function eliminate(b,reason){if(!b.alive)return;b.alive=false;addLog(b,reason);}
function collidePin(b,p){
 const dx=b.x-p.x,dy=b.y-p.y,d2=dx*dx+dy*dy,min=R+p.r;
 if(d2>=min*min||d2<.0001)return;
 const d=Math.sqrt(d2),nx=dx/d,ny=dy/d,over=min-d;
 b.x+=nx*over;b.y+=ny*over;
 const dot=b.vx*nx+b.vy*ny;
 if(dot<0){b.vx-=1.72*dot*nx;b.vy-=1.72*dot*ny;}
}
function collidePaddle(b,p){
 const c=Math.cos(p.angle),s=Math.sin(p.angle),dx=b.x-W/2,dy=b.y-p.y;
 const lx=dx*c+dy*s,ly=-dx*s+dy*c;
 const qx=clamp(lx,-p.len/2,p.len/2),qy=clamp(ly,-p.thick/2,p.thick/2);
 const ex=lx-qx,ey=ly-qy,d2=ex*ex+ey*ey,min=R+1.5;
 if(d2>=min*min||d2<.0001)return;
 const d=Math.sqrt(d2),nx=(ex*c-ey*s)/d,ny=(ex*s+ey*c)/d;
 b.x+=nx*(min-d);b.y+=ny*(min-d);
 const dot=b.vx*nx+b.vy*ny;
 if(dot<0){b.vx-=1.82*dot*nx;b.vy-=1.82*dot*ny;}
}
function step(dt){
 elapsed+=dt;
 for(const p of paddles)p.angle=Math.sin(elapsed*1.35+p.phase)*.52*p.dir;
 let alive=0,first=null;
 for(const b of balls){
  if(!b.alive)continue;alive++;if(!first)first=b;
  b.vy=Math.min(1450,b.vy+G*dt);b.vx*=.9992;
  b.x+=b.vx*dt;b.y+=b.vy*dt;
  if(b.x<R+24){b.x=R+24;b.vx=Math.abs(b.vx)*.72;}
  if(b.x>W-R-24){b.x=W-R-24;b.vx=-Math.abs(b.vx)*.72;}
  // Land on nearby decks and roll along their shallow slope.
  for(const p of platforms){
   if(b.x<p.x1-R||b.x>p.x2+R||Math.abs(b.y-p.y)>42)continue;
   const surface=p.y+p.slope*(b.x-(p.x1+p.x2)/2);
   if(b.y+R>=surface&&b.y-R<surface+22&&b.vy>=0){b.y=surface-R;b.vy=0;b.vx+=p.slope*G*dt*1.6;b.vx*=.994;}
  }
  // Local obstacle windows: only inspect nearby pins and one/two paddles.
  const row=Math.floor((b.y-520)/405),col=Math.floor((b.x-75)/69);
  for(let rr=Math.max(0,row-1);rr<=Math.min(10,row+1);rr++){
   const base=rr*39;
   for(let pr=0;pr<3;pr++)for(let pc=Math.max(0,col-2);pc<=Math.min(12,col+2);pc++){
    const p=pins[base+pr*13+pc];if(p&&Math.abs(p.y-b.y)<95&&Math.abs(p.x-b.x)<75)collidePin(b,p);
   }
   const p=paddles[rr];if(p&&Math.abs(p.y-b.y)<p.len*.6+25)collidePaddle(b,p);
  }
  if(b.y>H-85){if(Math.random()<.999)eliminate(b,"Финишная воронка");else{finish(b);return;}}
  if(b.y>H+80)eliminate(b,"Вылет с арены");
 }
 // Spatial hash: local contacts only, no all-pairs scan.
 grid.clear();
 for(const b of balls){if(!b.alive)continue;const gx=Math.floor(b.x/cell),gy=Math.floor(b.y/cell),key=gy*256+gx;let a=grid.get(key);if(!a)grid.set(key,a=[]);a.push(b);}
 for(const [key,list] of grid){
  const gy=Math.floor(key/256),gx=key-gy*256;
  for(const a of list)for(let oy=0;oy<=1;oy++)for(let ox=oy===0?0:-1;ox<=1;ox++){
   const other=grid.get((gy+oy)*256+gx+ox);if(!other)continue;
   for(const b of other){if(a.id>=b.id)continue;const dx=b.x-a.x,dy=b.y-a.y,d2=dx*dx+dy*dy,min=R*2;if(d2<=0||d2>=min*min)continue;
    const d=Math.sqrt(d2),nx=dx/d,ny=dy/d,over=(min-d)*.5;a.x-=nx*over;a.y-=ny*over;b.x+=nx*over;b.y+=ny*over;
    const rel=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;if(rel<0){const j=-rel*.42;a.vx-=j*nx;a.vy-=j*ny;b.vx+=j*nx;b.vy+=j*ny;}
   }
  }
 }
 if(mode==="last"&&first){cam.x+=(first.x-cam.x)*.055;cam.y+=(first.y-cam.y)*.055;}
 if(alive===0&&running)finish(null);
}
function formatTime(t){const m=Math.floor(t/60),s=Math.floor(t%60);return String(m).padStart(2,"0")+":"+String(s).padStart(2,"0");}
function updateStats(){const n=balls.reduce((v,b)=>v+(b.alive?1:0),0);$("alive").textContent=n.toLocaleString("ru-RU");$("out").textContent=(TOTAL-n).toLocaleString("ru-RU");$("debugAlive").textContent=n.toLocaleString("ru-RU");$("debugOut").textContent=(TOTAL-n).toLocaleString("ru-RU");}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function renderLogs(){const q=$("debugSearch").value.toLowerCase();$("logList").innerHTML=logs.filter(x=>(x.name+" "+x.uid).toLowerCase().includes(q)).slice(0,250).map(x=>'<div class="log-row" data-x="'+x.x+'" data-y="'+x.y+'"><span class="mini-avatar" style="background:'+x.color+'">'+x.name[0].toUpperCase()+'</span><span class="person"><b>'+esc(x.name)+'</b><small>'+esc(x.uid)+' · '+formatTime(x.time)+'</small></span><span class="event-tag">'+esc(x.reason)+'</span></div>').join("")||'<div class="empty">Событий пока нет</div>';}
function renderTop(){const q=$("topSearch").value.toLowerCase();$("topList").innerHTML=balls.slice(0,50).filter(b=>(b.name+" "+b.uid).toLowerCase().includes(q)).map((b,i)=>'<div class="top-row" data-id="'+b.id+'"><span class="rank">'+String(i+1).padStart(2,"0")+'</span><span class="mini-avatar" style="background:'+b.color+'">'+b.name[0].toUpperCase()+'</span><span class="person"><b>'+esc(b.name)+'</b><small>'+esc(b.uid)+'</small></span></div>').join("");}
function finish(b){running=false;finished=true;cancelAnimationFrame(raf);updateStats();$("status").textContent="ЗАВЕРШЕНО";$("pause").disabled=true;if(b){$("winnerName").textContent=b.name;$("winnerId").textContent=b.uid;$("winnerAvatar").textContent=b.name[0].toUpperCase();$("winner").classList.remove("hidden");cam.x=b.x;cam.y=b.y;}}
function frame(now){
 if(!running)return;const real=Math.min((now-last)/1000,.05);last=now;
 if(!paused){acc+=real*speed;const fixed=1/20;let n=0;while(acc>=fixed&&n<2){step(fixed);acc-=fixed;n++;}if(elapsed>0&&Math.floor(elapsed*3)!==Math.floor((elapsed-real)*3)){updateStats();renderLogs();}}
 draw();raf=requestAnimationFrame(frame);
}
function start(){if(running)return;running=true;paused=false;elapsed=0;acc=0;last=performance.now();$("welcome").classList.add("hidden");$("winner").classList.add("hidden");$("status").textContent="LIVE";$("pause").disabled=false;$("pause").textContent="ПАУЗА";raf=requestAnimationFrame(frame);}
function reset(){running=false;paused=false;finished=false;cancelAnimationFrame(raf);elapsed=0;makeBalls();$("status").textContent="ГОТОВО";$("pause").disabled=true;$("pause").textContent="ПАУЗА";$("winner").classList.add("hidden");$("welcome").classList.remove("hidden");cam={x:W/2,y:360,zoom:.65};draw();}
function zoom(f,x=size().w/2,y=size().h/2){const p=screenToWorld(x,y);cam.zoom=clamp(cam.zoom*f,.12,1.8);const q=screenToWorld(x,y);cam.x+=p.x-q.x;cam.y+=p.y-q.y;draw();}
function fit(){const s=size();cam.zoom=Math.min(s.w/W,s.h/H)*.92;cam.x=W/2;cam.y=H/2;draw();}
function resize(){const d=Math.min(devicePixelRatio||1,1.5),s=size();canvas.width=Math.round(s.w*d);canvas.height=Math.round(s.h*d);ctx.setTransform(d,0,0,d,0,0);draw();}
canvas.addEventListener("pointerdown",e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,cx:cam.x,cy:cam.y};});
canvas.addEventListener("pointermove",e=>{if(drag&&mode==="free"){cam.x=drag.cx-(e.clientX-drag.x)/cam.zoom;cam.y=drag.cy-(e.clientY-drag.y)/cam.zoom;draw();}});
canvas.addEventListener("pointerup",e=>{if(drag){drag=null;}});
canvas.addEventListener("wheel",e=>{e.preventDefault();zoom(e.deltaY<0?1.12:.89,e.offsetX,e.offsetY);},{passive:false});
$("zoomIn").onclick=()=>zoom(1.2);$("zoomOut").onclick=()=>zoom(.83);$("fit").onclick=fit;$("start").onclick=start;$("reset").onclick=reset;$("closeWinner").onclick=()=>$("winner").classList.add("hidden");
$("pause").onclick=()=>{paused=!paused;$("pause").textContent=paused?"ПРОДОЛЖИТЬ":"ПАУЗА";};
$("debugToggle").onclick=()=>$("debugPanel").classList.toggle("open");$("topToggle").onclick=()=>$("topPanel").classList.toggle("open");
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>$(b.dataset.close).classList.remove("open"));
$("cameraMode").onchange=e=>{mode=e.target.value;if(mode==="all")fit();else draw();};$("speed").onchange=e=>speed=Number(e.target.value);
$("debugSearch").oninput=renderLogs;$("topSearch").oninput=renderTop;
$("logList").onclick=e=>{const r=e.target.closest(".log-row");if(r){mode="free";$("cameraMode").value="free";cam.x=+r.dataset.x;cam.y=+r.dataset.y;draw();}};
$("topList").onclick=e=>{const r=e.target.closest(".top-row"),b=r&&balls[+r.dataset.id];if(b){mode="free";$("cameraMode").value="free";cam.x=b.x;cam.y=b.y;draw();}};
buildTower();makeBalls();fit();window.addEventListener("resize",resize);resize();
})();