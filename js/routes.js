// Центры соседних свободных квадратов соединены вдоль проходов.
function buildWalkGrid(clearance) {
  const step = Math.max(2, Math.min(10, scale / 6));
  const cols = Math.ceil(1060 / step), rows = Math.ceil(680 / step);
  const free = new Uint8Array(cols * rows);
  const margin = clearance * scale / 2000 + step / 2;
  const blocks = [...fixed, ...a.map(box)];
  const coords = id => [318 + id % cols * step, 70 + Math.floor(id / cols) * step];
  for (let id = 0; id < free.length; id++) {
    const [x,y] = coords(id);
    const space = [x-margin,y-margin,2*margin,2*margin];
    if (valid(space) && blocks.every(b => !overlap(space,b))) free[id] = 1;
  }
  function nearest(x,y,radius,accept=()=>true) {
    let best=-1, distance=radius;
    for(let id=0;id<free.length;id++) {
      if(!free[id]) continue;
      const [u,v]=coords(id), d=Math.hypot(u-x,v-y);
      if(d<=distance && accept(u,v)){ best=id;distance=d; }
    }
    return best;
  }
  function tree(start) {
    const parent=new Int32Array(free.length).fill(-1), depth=new Int32Array(free.length);
    const queue=new Int32Array(free.length);
    let head=0,end=1;
    queue[0]=start;parent[start]=start;
    while(head<end){
      const id=queue[head++];
      for(const next of [id-cols,id+cols,id%cols===0?-1:id-1,id%cols===cols-1?-1:id+1]){
        if(!free[next] || parent[next]!==-1) continue;
        queue[end++]=next;parent[next]=id;depth[next]=depth[id]+1;
      }
    }
    return {parent,depth};
  }
  return {coords,nearest,tree,step};
}

function parseTasks(text) {
  if(!text.trim()) throw Error('Введите МХ из сборочного листа.');
  return text.trim().split(/\n\s*\n/).map((part,i)=>{
    const stops=new Map();
    for(const line of part.trim().split(/\n/)){
      const match=line.trim().match(/^(\d{2,}\.\d{2,}\.\d{2,})(?:\s+(\d+))?$/);
      if(!match) throw Error('Проверьте строку задания '+(i+1)+' — '+line);
      const [,address,count]=match, qty=Number(count??1);
      const total=(stops.get(address)||0)+qty;
      if(!Number.isSafeInteger(total)||qty<1) throw Error('Проверьте количество для '+address);
      stops.set(address,total);
    }
    return stops;
  });
}

function resolveRack(address) {
  const [rack,shelf,cell]=address.split('.');
  let matches=a.filter(o=>!o.obs && o.name.trim()===address);
  if(!matches.length && rack!=='01' && +shelf>=1 && +shelf<=5 && +cell>=1 && +cell<=3)
    matches=a.filter(o=>!o.obs && !o.pallet && o.name.trim()===rack && (+shelf-1)*3+(+cell)<=o.n);
  if(matches.length!==1) throw Error(address+' — '+(matches.length?'найдено несколько объектов.':'укажите соответствующий стеллаж на плане.'));
  return matches[0];
}

function calculateRoutes(config) {
  const tasks=parseTasks(config.task);
  if(!config.start) throw Error('Укажите точку у выхода из приёмки.');
  if(!(Number(config.width)>0)) throw Error('Введите ширину тележки в миллиметрах.');
  const grid=buildWalkGrid(Number(config.width)), [sx,sy]=config.start;
  const start=grid.nearest(sx,sy,grid.step*0.71);
  if(start<0) throw Error('Старт недоступен. Отметьте свободное место перед выходом из приёмки.');
  const cache=new Map();
  function stop(address){
    if(cache.has(address))return cache.get(address);
    const rack=resolveRack(address), [x,y,w,h]=front(rack);
    if(!valid(box(rack))||[...fixed,...a.filter(o=>o!==rack).map(box)].some(b=>overlap(box(rack),b)))
      throw Error(address+' — стеллаж пересекает границу или другой объект.');
    const node=grid.nearest(x+w/2,y+h/2,Math.hypot(w,h)/2,
      (u,v)=>u>=x&&u<=x+w&&v>=y&&v<=y+h);
    if(node<0) throw Error(address+' — у стороны отбора нет места для тележки.');
    cache.set(address,node);return node;
  }
  return tasks.map(stops=>{
    const names=[...stops.keys()], nodes=[start,...names.map(stop)];
    const paths=nodes.map(()=>[]), distances=nodes.map(()=>[]);
    for(let i=0;i<nodes.length;i++){
      const {parent,depth}=grid.tree(nodes[i]);
      for(let j=0;j<nodes.length;j++){
        let id=nodes[j];
        if(parent[id]<0)throw Error('Нет прохода к МХ '+names[j-1]+'. Проверьте препятствия и ширину тележки.');
        const path=[id];
        while(id!==nodes[i]){id=parent[id];path.push(id);}
        paths[i][j]=path.reverse(); distances[i][j]=depth[nodes[j]];
      }
    }
    const original=names.map((_,i)=>i+1);
    const legs=order=>[0,...order,0];
    const length=order=>legs(order).slice(1).reduce((s,n,i)=>s+distances[i===0?0:order[i-1]][n],0);
    const pending=new Set(original), greedy=[];
    let current=0;
    while(pending.size){
      const next=[...pending].reduce((best,n)=>distances[current][n]<distances[current][best]?n:best);
      greedy.push(next);pending.delete(next);current=next;
    }
    let better=length(greedy)<length(original)?greedy:original.slice();
    let changed=true;
    while(changed){
      changed=false;
      for(let i=0;i<better.length-1;i++)for(let j=i+1;j<better.length;j++){
        const prev=better[i-1]??0, next=better[j+1]??0, l=better[i],r=better[j];
        if(distances[prev][r]+distances[l][next]<distances[prev][l]+distances[r][next]){
          better.splice(i,j-i+1,...better.slice(i,j+1).reverse()); changed=true;
        }
      }
    }
    function route(order){
      const cycle=legs(order);
      const points=cycle.slice(1).flatMap((n,i)=>paths[cycle[i]][n].map(grid.coords));
      return {meters:length(order)*grid.step/scale,points,order:order.map(n=>names[n-1])};
    }
    return {original:route(original),better:route(better),units:[...stops.values()].reduce((s,n)=>s+n,0),stops:stops.size};
  });
}
