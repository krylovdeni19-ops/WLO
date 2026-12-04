const $ = (id) => document.getElementById(id),
  svg = $("svg"),
  ns = "http://www.w3.org/2000/svg";
let a = [],
  sel = null,
  history = [],
  scale = 24,
  view = [270, 45, 1320, 750],
  drag = null,
  cal = null;
const fixed = [
  [317, 156, 65, 134],
  [317, 450, 113, 42],
  [317, 492, 65, 258],
  [728, 342, 14, 14],
  [1144, 342, 14, 14],
  [728, 479, 14, 14],
  [1144, 479, 14, 14],
  [728, 619, 14, 14],
  [1144, 619, 14, 14],
  [728, 204, 14, 12],
  [1144, 204, 12, 14],
  [1296, 214, 80, 140],
  [433, 82, 301, 122],
];
const inside = (x, y) =>
  (x >= 382 && x <= 1375 && y >= 205 && y <= 748) ||
  (x >= 1146 && x <= 1375 && y >= 70 && y <= 214) ||
  (x >= 318 && x <= 432 && y >= 290 && y <= 450);
function snap() {
  history.push(JSON.stringify({ a, scale, trip, baseline }));
  if (history.length > 60) history.shift();
}
function box(o) {
  let w = (o.w * scale) / 1000,
    d = (o.d * scale) / 1000;
  return o.r % 180
    ? [o.x - d / 2, o.y - w / 2, d, w]
    : [o.x - w / 2, o.y - d / 2, w, d];
}
function overlap(b, c) {
  return (
    b[0] < c[0] + c[2] - 0.01 &&
    b[0] + b[2] > c[0] + 0.01 &&
    b[1] < c[1] + c[3] - 0.01 &&
    b[1] + b[3] > c[1] + 0.01
  );
}
function front(o) {
  let w = (o.w * scale) / 1000,
    d = (o.d * scale) / 1000,
    g = 1.1 * scale;
  switch (o.r % 360) {
    case 0:
      return [o.x - w / 2, o.y + d / 2, w, g];
    case 90:
      return [o.x - d / 2 - g, o.y - w / 2, g, w];
    case 180:
      return [o.x - w / 2, o.y - d / 2 - g, w, g];
    default:
      return [o.x + d / 2, o.y - w / 2, g, w];
  }
}
function valid(b) {
  return [
    [b[0], b[1]],
    [b[0] + b[2], b[1]],
    [b[0], b[1] + b[3]],
    [b[0] + b[2], b[1] + b[3]],
  ].every((p) => inside(...p));
}
function el(tag, attrs, parent) {
  let e = document.createElementNS(ns, tag);
  for (let k in attrs) e.setAttribute(k, attrs[k]);
  parent.append(e);
  return e;
}
let group = [], frame = null, armed = false;
function drawSelection() {
  const layer=$("selection");
  layer.replaceChildren();
  for(const rack of group){
    const [x,y,width,height]=box(rack);
    el("rect",{x:x-1,y:y-1,width:width+2,height:height+2,fill:"none",stroke:"#763bc9","stroke-width":2},layer);
  }
  if(frame) el("rect",{x:Math.min(frame.x,frame.u),y:Math.min(frame.y,frame.v),
    width:Math.abs(frame.x-frame.u),height:Math.abs(frame.y-frame.v),stroke:"#763bc9",fill:"#763bc9","fill-opacity":0.12},layer);
  $("vertical").disabled=$("horizontal").disabled=group.length<2;
  svg.classList.toggle("selecting",armed);
  $("marquee").textContent=armed?"Отменить выделение":"Выделить ряд";
  $("marquee").setAttribute("aria-pressed",String(armed));
  $("groupInfo").textContent=armed?"Щёлкните стеллаж ряда или протяните рамку":group.length?"Выбрано: "+group.length:"";
}
function resetSelection(){group=[];frame=null;armed=false;drawSelection();}
$("marquee").onclick=()=>{if(!a.some(o=>!o.obs)){ $("groupInfo").textContent="На плане пока нет стеллажей. Откройте JSON расстановки или добавьте стеллаж.";return;}const enable=!armed;resetSelection();choose(null);armed=enable;cal=null;pickingStart=false;drawSelection();};
function alignGroup(axis){
  if(group.length<2)return;
  const anchor=group.reduce((p,q)=>axis==="x"?(p.y<=q.y?p:q):(p.x<=q.x?p:q));
  if(group.every(o=>o[axis]===anchor[axis]))return;
  snap();
  for(const rack of group)rack[axis]=anchor[axis];
  render();
}
$("vertical").onclick=()=>alignGroup("x");
$("horizontal").onclick=()=>alignGroup("y");
function render() {
  drawSelection();
  updateOverlay();
  $("objects").replaceChildren();
  let issues = 0;
  for (let o of a) {
    let b = box(o),
      f = front(o),
      others = a
        .filter((p) => p !== o)
        .map(box)
        .concat(fixed),
      bad = !valid(b) || others.some((c) => overlap(b, c)),
      aisle =
        !o.obs && !o.pallet && (!valid(f) || others.some((c) => overlap(f, c)));
    if (bad || aisle) issues++;
    if (!o.obs && !o.pallet)
      el(
        "rect",
        {
          x: f[0],
          y: f[1],
          width: f[2],
          height: f[3],
          fill: aisle ? "#f59e0b" : "#64b5f6",
          opacity: o.id === sel ? 0.25 : 0.09,
          "pointer-events": "none",
        },
        $("objects"),
      );
    let g = el(
        "g",
        {
          transform: `translate(${o.x} ${o.y}) rotate(${o.r})`,
          "data-id": o.id,
        },
        $("objects"),
      ),
      w = (o.w * scale) / 1000,
      d = (o.d * scale) / 1000;
    el(
      "rect",
      {
        x: -w / 2,
        y: -d / 2,
        width: w,
        height: d,
        fill: o.obs
          ? "#77828c"
          : o.pallet
            ? "#d8aa62"
            : o.new
              ? "#8fd4bf"
              : "#8cb9df",
        stroke: bad
          ? "#d52c36"
          : aisle
            ? "#e08a13"
            : o.id === sel
              ? "#005ca8"
              : "#41637c",
        "stroke-width": o.id === sel ? 2 : 1,
      },
      g,
    );
    if (!o.obs)
      el(
        "path",
        {
          d: `M${-w / 2} ${d / 2}H${w / 2}`,
          stroke: "#203b53",
          "stroke-width": 2,
        },
        g,
      );
    let t = el(
      "text",
      {
        "text-anchor": "middle",
        y: 2,
        "font-size": Math.min(8, d * 0.55),
        "pointer-events": "none",
      },
      g,
    );
    t.textContent = o.name;
  }
  let racks = a.filter((o) => !o.obs),
    newCount = racks.filter((o) => o.new).length;
  $("stats").textContent =
    `Стеллажи: ${racks.length} · МХ: ${racks.reduce((s, o) => s + o.n, 0)} · Новые: ${newCount}/84 · Предупреждения: ${issues}${newCount > 84 ? " · превышен запас новых стеллажей" : ""} | Проверки ориентировочные, не инженерное согласование.`;
  $("pat").setAttribute("width", scale);
  $("pat").setAttribute("height", scale);
  $("gp").setAttribute("d", `M${scale} 0H0V${scale}`);
}
function choose(o) {
  resetSelection();
  sel = o?.id ?? null;
  for (const key of ["w", "d", "n"]) {
    $("edit-" + key).value = o?.[key] ?? "";
    $("edit-" + key).disabled = !o || (key === "n" && o.obs);
  }
  $("name").value = o?.name ?? "";
  for (const key of ["apply", "rot", "copy", "del", "name"])
    $(key).disabled = !o;
  render();
}
function current() {
  return a.find((o) => o.id === sel);
}
function dims(prefix = "") {
  let w = +$(prefix + "w").value,
    d = +$(prefix + "d").value,
    n = +$(prefix + "n").value;
  if (!(
    $(prefix + "n").value !== "" &&
    Number.isFinite(w) &&
    Number.isFinite(d) &&
    w > 0 &&
    d > 0 &&
    Number.isSafeInteger(n) &&
    n >= 0
  )) {
    alert("Проверьте размеры и число МХ");
    return null;
  }
  return { w, d, n };
}
function nextLabel() {
  let n = 2;
  const names = new Set(a.map((o) => o.name));
  while (names.has(String(n).padStart(2, "0"))) n++;
  return String(n).padStart(2, "0");
}
function add(obs = false) {
  let v = dims();
  if (!v) return;
  snap();
  let o = {
    ...v,
    id: crypto.randomUUID?.() || String(Date.now()),
    x: 850,
    y: 400,
    r: 0,
    obs,
    pallet: !obs && $("type").selectedIndex === 5,
    new: !obs && $("type").selectedIndex === 3,
    name: obs ? "Преп." : nextLabel(),
  };
  if (obs) o.n = 0;
  a.push(o);
  choose(o);
}
$("add").onclick = () => add();
$("obs").onclick = () => add(true);
$("type").onchange = () => {
  let [w, d, n] = $("type").value.split(",");
  $("w").value = w;
  $("d").value = d;
  $("n").value = n;
};
$("apply").onclick = () => {
  let o = current();
  if (!o) return;
  let v = dims("edit-");
  if (v) {
    snap();
    Object.assign(o, v, { name: $("name").value });
    if (o.obs) o.n = 0;
    render();
  }
};
$("name").onchange = () => {
  let o = current();
  if (o) {
    snap();
    o.name = $("name").value;
    render();
  }
};
$("rot").onclick = () => {
  let o = current();
  if (o) {
    snap();
    o.r = (o.r + 90) % 360;
    render();
  }
};
$("copy").onclick = () => {
  let o = current();
  if (o) {
    snap();
    let p = {
      ...o,
      id: crypto.randomUUID?.() || String(Date.now()),
      x: o.x + scale * 1.5,
      name: o.name + "к", rowId:undefined,
    };
    a.push(p);
    choose(p);
  }
};
$("del").onclick = () => {
  if (current()) {
    snap();
    a = a.filter((o) => o.id !== sel);
    choose(null);
  }
};
function setscale(v) {
  scale = v;
  $("scale").value = v;
  render();
}
$("scale").onchange = () => {
  let v = +$("scale").value;
  if (Number.isFinite(v) && v > 0) {
    snap();
    trip.calibrated=false;
    setscale(v);
  } else {
    $("scale").value = scale;
    alert("Введите положительный масштаб");
  }
};
$("undo").onclick = () => {
  if (history.length) {
    let p = JSON.parse(history.pop());
    a = p.a;
    restoreTrip(p);
    setscale(p.scale);
    choose(null);
  }
};
function point(e) {
  let p = svg.createSVGPoint();
  p.x = e.clientX;
  p.y = e.clientY;
  return p.matrixTransform(svg.getScreenCTM().inverse());
}
function updateView() {
  svg.setAttribute("viewBox", view.join(" "));
}
function membersOfRow(rack){
      const vertical=rack.r%180!==0;
      const along=vertical?"y":"x", across=vertical?"x":"y";
      const inLine=a.filter(o=>!o.obs && o.r%180===rack.r%180 &&
        Math.abs(o[across]-rack[across])<=rack.d*scale/1000).sort((l,r)=>l[along]-r[along]);
      const near=(l,r)=>r[along]-l[along]<=(l.w+r.w)*scale/2000+0.5*scale;
      let first=inLine.indexOf(rack),last=first;
      while(first>0 && near(inLine[first-1],inLine[first]))first--;
      while(last+1<inLine.length && near(inLine[last],inLine[last+1]))last++;
      return rack.rowId ? a.filter(o=>!o.obs && o.rowId===rack.rowId) : inLine.slice(first,last+1);
}
let moveMode=false;
function setMoveMode(enabled){
  moveMode=enabled;
  $("moveRow").setAttribute("aria-pressed",String(enabled));
  if(enabled)$("groupInfo").textContent="Зажмите любой стеллаж ряда и потяните мышью.";
}
$("moveRow").onclick=()=>{
  const enable=!moveMode;
  if(enable){armed=false;frame=null;cal=null;pickingStart=false;}
  drawSelection();setMoveMode(enable);
};
document.addEventListener("pointerdown",e=>{
  if(moveMode && !svg.contains(e.target) && !$("moveRow").contains(e.target)){setMoveMode(false);drawSelection();}
},true);
document.addEventListener("keydown",e=>{if(e.key==="Escape")setMoveMode(false);});
svg.onpointerdown = (e) => {
  let p = point(e);
  if (pickingStart) {snap();trip.start=[p.x,p.y];pickingStart=false;clearResults();render();return;}
  if (cal !== null) {
    if (!cal.length) {
      cal.push(p);
      alert("Выберите вторую точку");
    } else {
      let m = Number(prompt("Расстояние между точками, метров"));
      const value = Math.hypot(p.x - cal[0].x, p.y - cal[0].y) / m;
      if (Number.isFinite(value) && value > 0) {
        snap();
        trip.calibrated=true;
        setscale(value);
      } else if (m !== 0) {
        alert("Нужны две разные точки и положительное расстояние");
      }
      cal = null;
    }
    return;
  }
  if(armed || e.shiftKey){
    const rack=a.find(o=>!o.obs && o.id===e.target.closest("[data-id]")?.dataset.id);
    choose(null);armed=true;frame={x:p.x,y:p.y,u:p.x,v:p.y,rack,id:e.pointerId,startX:e.clientX,startY:e.clientY};
    svg.setPointerCapture(e.pointerId);drawSelection();return;
  }
  let id = e.target.closest("[data-id]")?.dataset.id,
    o = a.find((x) => x.id === id);
  if(moveMode){
    if(!o || o.obs)return;
    if(!group.includes(o))group=membersOfRow(o);
    drawSelection();
  }
  if(o && group.includes(o)){
    drag={members:group.map(rack=>({rack,x:rack.x,y:rack.y})),start:p,pointer:e.pointerId,moved:false};
    svg.setPointerCapture(e.pointerId);return;
  }
  choose(o);
  if (o) {
    drag = { o, moved: false, dx: p.x - o.x, dy: p.y - o.y };
  } else drag = { p, view: [...view] };
  svg.setPointerCapture(e.pointerId);
};
svg.onpointermove = (e) => {
  if(frame && frame.id===e.pointerId){const p=point(e);frame.u=p.x;frame.v=p.y;drawSelection();return;}
  if (!drag) return;
  let p = point(e);
  if(drag.members){
    if(e.pointerId!==drag.pointer)return;
    const dx=p.x-drag.start.x,dy=p.y-drag.start.y;
    if(!drag.moved){if(Math.hypot(dx,dy)<0.01)return;snap();drag.moved=true;}
    for(const {rack,x,y} of drag.members){rack.x=x+dx;rack.y=y+dy;}
    render();return;
  }
  if (drag.o) {
    if (!drag.moved) {
      if (
        Math.hypot(p.x - drag.dx - drag.o.x, p.y - drag.dy - drag.o.y) < 0.001
      )
        return;
      snap();
      drag.moved = true;
    }
    drag.o.x = p.x - drag.dx;
    drag.o.y = p.y - drag.dy;
    render();
  } else {
    view[0] += drag.p.x - p.x;
    view[1] += drag.p.y - p.y;
    updateView();
  }
};
svg.onpointerup=e=>{
  if(frame && frame.id===e.pointerId){
    const p=point(e);
    group=a.filter(o=>!o.obs && o.x>=Math.min(frame.x,p.x) && o.x<=Math.max(frame.x,p.x)
      && o.y>=Math.min(frame.y,p.y) && o.y<=Math.max(frame.y,p.y));
    if(frame.rack && Math.hypot(e.clientX-frame.startX,e.clientY-frame.startY)<5){
      group=membersOfRow(frame.rack);
    }
    frame=null;armed=group.length===0;drawSelection();
    if(armed)$("groupInfo").textContent="Ряд не попал в выделение. Щёлкните по стеллажу или протяните рамку.";
  }
  drag=null;
};
svg.onpointercancel=()=>{drag=null;resetSelection();};
document.addEventListener("keydown",e=>{if(e.key==="Escape")resetSelection();});
svg.onwheel = (e) => {
  e.preventDefault();
  let p = point(e),
    k = e.deltaY > 0 ? 1.12 : 0.89;
  if (view[2] * k < 80 || view[2] * k > 5000) return;
  view = [
    p.x + (view[0] - p.x) * k,
    p.y + (view[1] - p.y) * k,
    view[2] * k,
    view[3] * k,
  ];
  updateView();
};
$("cal").onclick = () => {
  pickingStart=false;
  cal = [];
  alert("Выберите первую точку известного отрезка");
};
$("reset").onclick = () => {
  view = [270, 45, 1320, 750];
  updateView();
};
$("grid").onclick = () => {
  $("gr").style.display = $("gr").style.display === "none" ? "" : "none";
};
$("clear").onclick = () => {
  if (confirm("Удалить все добавленные объекты?")) {
    snap();
    a = [];
    choose(null);
  }
};
$("save").onclick = () => {
  let u = URL.createObjectURL(
      new Blob([JSON.stringify({ version: 2, scale, a, trip, baseline }, null, 2)], {
        type: "application/json",
      }),
    ),
    l = document.createElement("a");
  l.href = u;
  l.download = "warehouse-layout.json";
  l.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
};
function validProject(p) {
  if (
    !p ||
    !(p.version === undefined || p.version === 1 || p.version === 2) ||
    !Number.isFinite(p.scale) ||
    p.scale <= 0 ||
    (p.version === 2 && !validTrip(p.trip)) ||
    (p.trip !== undefined && !validTrip(p.trip)) ||
    (p.baseline != null && (p.baseline.baseline != null || !validTrip(p.baseline.trip) || !Number.isFinite(p.baseline.meters) || p.baseline.meters<0 || !validProject(p.baseline))) ||
    !Array.isArray(p.a)
  )
    return false;
  const ids = new Set();
  return p.a.every((o) => {
    if (
      !o ||
      typeof o.id !== "string" ||
      !o.id ||
      ids.has(o.id) ||
      typeof o.name !== "string"
    )
      return false;
    ids.add(o.id);
    return (
      [o.x, o.y, o.w, o.d].every(Number.isFinite) &&
      o.w > 0 &&
      o.d > 0 &&
      [0, 90, 180, 270].includes(o.r) &&
      Number.isSafeInteger(o.n) &&
      o.n >= 0 &&
      ["obs", "pallet", "new"].every((k) => typeof o[k] === "boolean") &&
      (!o.obs || (o.n === 0 && !o.new && !o.pallet)) &&
      !(o.new && o.pallet)
    );
  });
}
$("load").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  try {
    let p = JSON.parse(await e.target.files[0].text());
    if (!validProject(p)) throw Error();
    snap();
    a = p.a;
    restoreTrip(p);
    setscale(p.scale);
    choose(null);
  } catch {
    alert("Некорректный файл проекта");
  }
  e.target.value = "";
};
