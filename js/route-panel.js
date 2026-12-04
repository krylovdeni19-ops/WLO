const emptyTrip=()=>({start:null,task:'',width:'',speed:'',pick:'',calibrated:false});
let trip=emptyTrip(), baseline=null, results=null, pickingStart=false, lastGeometry='';
const metric=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
function validTrip(t){
  return t && (t.start===null || (Array.isArray(t.start)&&t.start.length===2&&t.start.every(Number.isFinite))) &&
    ['task','width','speed','pick'].every(k=>typeof t[k]==='string') && typeof t.calibrated==='boolean';
}
function restoreTrip(project){
  trip=project.trip??emptyTrip();baseline=project.baseline??null;pickingStart=false;
  for(const key of ['task','width','speed','pick']) $(key).value=trip[key];
  clearResults();
}
function clearResults(){
  results=null;$('report').textContent='';$('path').replaceChildren();$('taskIndex').replaceChildren();
}
function updateOverlay(){
  const signature=JSON.stringify([scale,a,trip.start]);
  if(signature!==lastGeometry){clearResults();lastGeometry=signature;}
  $('origin').replaceChildren();
  if(trip.start)el('circle',{cx:trip.start[0],cy:trip.start[1],r:5,fill:'#147548',stroke:'white'},$('origin'));
  $('calStatus').textContent=trip.calibrated?'Масштаб откалиброван':'Масштаб предварительный';
  $('returnBase').disabled=!baseline;
}
function drawReport(){
  if(!results)return;
  const idx=+$('taskIndex').value, key=$('routeKind').value;
  const entry=results[idx], route=entry[key];
  const sum=k=>results.reduce((v,r)=>v+r[k].meters,0);
  const original=sum('original'),best=sum('better');
  const units=results.reduce((v,r)=>v+r.units,0);
  const lines=[...(trip.demo?['Учебная расстановка · условные данные']:[]),trip.calibrated?'По заданному обмеру':'Предварительно · масштаб без обмера',
    'По листам: '+metric(original)+' м · предложенный порядок: '+metric(best)+' м',
    'Экономия: '+metric(original-best)+' м · пробег по всем введённым заданиям: '+(best/1000).toLocaleString('ru-RU',{maximumFractionDigits:3})+' км',
    'Задание '+(idx+1)+': '+entry.stops+' МХ · '+entry.units+' шт. · '+metric(route.meters)+' м',
    'Приёмка → '+route.order.join(' → ')+' → приёмка'];
  if(+trip.speed>0){
    const walk=best/+trip.speed;
    lines.push('Ходьба по всем заданиям: '+metric(walk)+' мин · по листам: '+metric(original/+trip.speed)+' мин');
    if(trip.pick!=='')lines.push('С отбором: '+metric(walk+units*Number(trip.pick)/60)+' мин · по листам: '+metric(original/+trip.speed+units*Number(trip.pick)/60)+' мин');
  }
  if(baseline && JSON.stringify([baseline.scale,baseline.trip.start,baseline.trip.task,baseline.trip.width])===JSON.stringify([scale,trip.start,trip.task,trip.width])){
    lines.push('Исходная расстановка, предложенный порядок: '+metric(baseline.meters)+' м. Изменение пробега после перестановки: '+metric(best-baseline.meters)+' м.');
  }else if(baseline) lines.push('Для сравнения восстановите исходные задания, ширину тележки, старт и масштаб.');
  $('report').textContent=lines.join('\n');
  $('path').replaceChildren();
  el('polyline',{points:route.points.map(p=>p.join(',')).join(' '),fill:'none',stroke:key==='better'?'#087451':'#ab5626','stroke-width':3,opacity:0.55},$('path'));
  drawArrows(route.points,key==='better'?'#075c43':'#8c4522');
}
function drawArrows(points,color){
  // Для встречных направлений указатели смещаются вправо по ходу движения.
  let distance=0;
  for(let i=1;i<points.length;i++){
    const [x,y]=points[i-1], dx=points[i][0]-x, dy=points[i][1]-y,len=Math.hypot(dx,dy);
    if(!len)continue;
    const ux=dx/len,uy=dy/len;
    if(distance===0 || distance+len>=20 || i===points.length-1){
      const cx=x+dx/2-uy*3,cy=y+dy/2+ux*3;
      el('path',{d:'M-3 -2.2 L2 0 L-3 2.2',transform:'translate('+cx+' '+cy+') rotate('+Math.atan2(dy,dx)*180/Math.PI+')',fill:'none',stroke:color,'stroke-width':1.6},$('path'));
      distance=0;
    }
    distance+=len;
  }
}
function calculate(){
  clearResults();
  try{
    if((trip.speed!==''&&!(+trip.speed>0)) || (trip.pick!==''&&!(+trip.pick>=0))) throw Error('Проверьте скорость и время отбора.');
    results=calculateRoutes(trip);
    results.forEach((_,i)=>$('taskIndex').add(new Option('Задание '+(i+1),i)));
    drawReport();
  } catch(e){$('report').textContent=e.message;}
}
for(const key of ['task','width','speed','pick'])$(key).oninput=()=>{trip[key]=$(key).value;clearResults();};
$('calculate').onclick=calculate;
$('routeKind').onchange=$('taskIndex').onchange=drawReport;
$('setStart').onclick=()=>{pickingStart=true;cal=null;$('report').textContent='Нажмите на свободный проход у выхода из приёмки.';};
$('makeBase').onclick=()=>{
  calculate();if(!results)return;
  if(baseline && !confirm('Заменить исходную расстановку текущей?'))return;
  snap();baseline=JSON.parse(JSON.stringify({version:1,a,scale,trip,meters:results.reduce((s,r)=>s+r.better.meters,0)}));
  updateOverlay();drawReport();
};
$('returnBase').onclick=()=>{
  if(!baseline || !confirm('Вернуться к исходной расстановке? Текущий вариант можно вернуть отменой.'))return;
  snap();a=structuredClone(baseline.a);restoreTrip({trip:structuredClone(baseline.trip),baseline});setscale(baseline.scale);choose(null);
  calculate();
};
$('demo').onclick=()=>{
  if(!confirm('Открыть учебный пример? Предыдущий план можно вернуть отменой.'))return;
  snap();
  a=[[850,360],[1050,390],[900,390]].map(([x,y],i)=>({id:'demo'+i,x,y,r:0,w:1250,d:600,n:15,obs:false,pallet:false,new:true,name:'0'+(2+i)}));
  restoreTrip({trip:{demo:true,start:[590,230],width:'600',speed:'60',pick:'8',calibrated:false,task:'03.01.01 2\n02.01.01\n04.01.01\n03.01.01'}});
  setscale(24);choose(null);calculate();
};

choose(null);
