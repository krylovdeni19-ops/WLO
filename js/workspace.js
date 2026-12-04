let pendingRow=null;
function cancelRow(){pendingRow=null;$('rowHint').textContent='';svg.classList.remove('placing');}
function switchTab(tab){
  cancelRow();resetSelection();cal=null;pickingStart=false;
  for(const key of ['layout','picking','analytics'])$(key).hidden=key!==tab;
  $('panel').hidden=$('map').hidden=tab==='analytics';
  document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.tab===tab)));
  if(tab==='analytics')showStatistics();
}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
$('rowAdd').onclick=()=>{
  cancelRow();
  const size=dims(), count=$('count').valueAsNumber,gap=$('gap').valueAsNumber;
  if(!size)return;
  if(!Number.isSafeInteger(count)||count<1||count>1000||!(gap>=0)){
    $('rowHint').textContent='Введите от 1 до 1000 стеллажей и неотрицательный зазор.';return;
  }
  pendingRow={...size,count,gap,direction:+$('direction').value,r:+$('angle').value,pallet:$('type').selectedIndex===5,new:$('type').selectedIndex===3};
  resetSelection();cal=null;pickingStart=false;svg.classList.add('placing');
  $('rowHint').textContent='Укажите центр первого стеллажа на плане. Esc — отмена.';
};
svg.addEventListener('pointerdown',e=>{
  if(!pendingRow)return;
  e.stopImmediatePropagation();
  const {count,gap,direction,...props}=pendingRow, start=point(e);
  const [dx,dy]=[[1,0],[0,1],[-1,0],[0,-1]][direction];
  const extent=(direction%2 === (props.r/90)%2)?props.w:props.d;
  const step=(extent+gap)*scale/1000;
  const rowId=crypto.randomUUID?.()||String(Date.now());
  const names=new Set(a.map(o=>o.name)), row=[];
  let number=2;
  for(let i=0;i<count;i++){
    while(names.has(String(number).padStart(2,'0')))number++;
    row.push({...props,rowId,x:start.x+i*step*dx,y:start.y+i*step*dy,obs:false,id:crypto.randomUUID?.()||'r'+Date.now()+'-'+i,name:String(number++).padStart(2,'0')});
  }
  const blocks=[...fixed,...a.map(box)];
  if(row.some(o=>!valid(box(o))||blocks.some(b=>overlap(box(o),b)))){
    $('rowHint').textContent='Ряд выходит за границу или пересекает объект. Выберите другую точку или измените параметры.';return;
  }
  snap();a.push(...row);cancelRow();choose(null);group=row;render();$('rowHint').textContent='Добавлено стеллажей: '+count;
},true);
document.addEventListener('pointerdown',e=>{if(pendingRow&&!svg.contains(e.target))cancelRow();},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')cancelRow();});
function showStatistics(){
  const racks=a.filter(o=>!o.obs), n=results?.length||0;
  const sum=k=>results?.reduce((s,r)=>s+r[k].meters,0)||0;
  const distance=sum('better'), units=results?.reduce((s,r)=>s+r.units,0)||0;
  const fmt=(v,u)=>metric(v)+' '+u;
  $('statScope').textContent=(trip.demo?'Учебный пример. ':'')+(n?'Предложенный маршрут · заданий: '+n+(trip.calibrated?'':' · предварительный масштаб'):'Для показателей сборки рассчитайте задания в разделе «Сборка».');
  const metrics=[['Вместимость',fmt(racks.reduce((s,o)=>s+o.n,0),'МХ')],['Стеллажи',String(racks.length)],['Средний путь за сборку',n?fmt(distance/n/1000,'км'):'—'],['Среднее время с отбором',n&&+trip.speed>0&&trip.pick!==''?fmt((distance/+trip.speed+units*(+trip.pick)/60)/n,'мин'):'—'],['Пробег по заданиям',n?fmt(distance/1000,'км'):'—'],['Экономия пути',n?fmt(sum('original')-distance,'м'):'—']];
  $('cards').replaceChildren();for(const [label,value] of metrics){const tile=document.createElement('article'),title=document.createElement('span'),num=document.createElement('strong');title.textContent=label;num.textContent=value;tile.append(title,num);$('cards').append(tile);}
  $('bars').replaceChildren();if(!n){$('bars').textContent='Пока нет рассчитанных заданий';return;}
  const max=Math.max(1,...results.map(r=>r.original.meters));
  results.forEach((r,i)=>{const h=document.createElement('h3');h.textContent='Задание '+(i+1);$('bars').append(h);for(const [key,title] of [['original','По листу'],['better','Предложенный']]){const b=document.createElement('div'),line=document.createElement('i');b.textContent=title+' · '+fmt(r[key].meters,'м');line.className=key;line.style.width=(100*r[key].meters/max)+'%';b.append(line);$('bars').append(b);}});
}
switchTab('layout');
