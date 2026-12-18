'use strict';
/* ====== ПРОТОТИП «КАРАВАН» — данные и корзина (localStorage) ====== */

var PRODUCTS = [
  {id:'w19',   cat:'Вода',  ic:'💧', name:'Вода 19 л (обмен бутыли)',      ds:'Артезианская, очистка 7 ступеней. Обмен на пустую бутыль.', price:150, unit:'шт',  hit:1},
  {id:'w19n',  cat:'Вода',  ic:'🧴', name:'Вода 19 л (новая тара)',        ds:'Новая бутыль с водой. Залог за тару — 350 ₽, возвратный.', price:500, unit:'шт',  hit:1},
  {id:'w6',    cat:'Вода',  ic:'🚰', name:'Вода 6 л',                      ds:'Формат для кулера и дома, без обмена.',                    price:90,  unit:'шт'},
  {id:'w15x6', cat:'Вода',  ic:'📦', name:'Вода 1,5 л (упак. 6 шт)',       ds:'Питьевая вода в ПЭТ-бутылке, упаковка 6 шт.',              price:180, unit:'упак'},
  {id:'p1',    cat:'Помпы', ic:'🫗', name:'Помпа механическая',            ds:'Ручная помпа на бутыль 19 л. Не требует питания.',         price:700, unit:'шт',  hit:1},
  {id:'p2',    cat:'Помпы', ic:'⚡', name:'Помпа электрическая',           ds:'Автоматическая подача, питание от батареек/USB.',          price:1500,unit:'шт'},
  {id:'c1',    cat:'Кулеры',ic:'🏢', name:'Кулер настольный',              ds:'Охлаждение и комнатная температура, компактный.',          price:4500,unit:'шт'},
  {id:'c2',    cat:'Кулеры',ic:'🏬', name:'Кулер напольный',               ds:'Охлаждение + нагрев, шкафчик под стаканы.',                price:6500,unit:'шт'},
  {id:'a1',    cat:'Аксессуары', ic:'🥤', name:'Стаканодержатель',     ds:'Крепится на кулер, держит стаканы.',                       price:500, unit:'шт'},
  {id:'a2',    cat:'Аксессуары', ic:'🧴', name:'Бутыль 19 л (пустая)', ds:'Новая возвратная бутыль для воды.',                        price:350, unit:'шт'}
];

var CART_KEY = 'kv_shop_cart';

function cartGet(){ try{return JSON.parse(localStorage.getItem(CART_KEY))||{}}catch(e){return {}} }
function cartSet(c){ try{localStorage.setItem(CART_KEY, JSON.stringify(c))}catch(e){} cartBadge(); }
function cartCount(){ var c=cartGet(),n=0; for(var k in c)n+=c[k]; return n }
function cartSum(){ var c=cartGet(),s=0; PRODUCTS.forEach(function(p){ if(c[p.id])s+=p.price*c[p.id] }); return s }
function cartAdd(id){ var c=cartGet(); c[id]=(c[id]||0)+1; cartSet(c); var p=PRODUCTS.find(function(x){return x.id===id}); toast('Добавлено: '+(p?p.name:id)); if(window.renderCart)renderCart(); }
function cartDec(id){ var c=cartGet(); if(!c[id])return; c[id]--; if(c[id]<=0)delete c[id]; cartSet(c); if(window.renderCart)renderCart(); }
function cartDel(id){ var c=cartGet(); delete c[id]; cartSet(c); if(window.renderCart)renderCart(); }
function cartClear(){ cartSet({}); if(window.renderCart)renderCart(); }

function fmt(n){ return n.toLocaleString('ru-RU')+' ₽' }

function cartBadge(){
  var el=document.getElementById('cartN'); if(!el)return;
  var n=cartCount(); el.textContent=n; el.style.display=n?'flex':'none';
}

function toast(msg){
  var t=document.createElement('div'); t.className='toast'; t.textContent=msg;
  document.body.appendChild(t); setTimeout(function(){ t.remove() },2200);
}

function productCard(p){
  return '<div class="card pd">'+
    '<div class="ph">'+p.ic+'</div>'+
    (p.hit?'<span class="badge">ХИТ</span>':'')+
    '<h3>'+p.name+'</h3>'+
    '<div class="ds">'+p.ds+'</div>'+
    '<div class="row"><span class="price">'+fmt(p.price)+' <small>/ '+p.unit+'</small></span>'+
    '<button class="btn add" onclick="cartAdd(\''+p.id+'\')">В корзину</button></div>'+
  '</div>';
}

function renderCatalog(filter){
  var wrap=document.getElementById('catalog'); if(!wrap)return;
  var cats=['Все'].concat(PRODUCTS.map(function(p){return p.cat}).filter(function(v,i,a){return a.indexOf(v)===i}));
  var tags=document.getElementById('tags');
  if(tags && !tags.dataset.done){
    tags.innerHTML=cats.map(function(c){ return '<button class="tag'+(c===(filter||'Все')?' on':'')+'" onclick="renderCatalog(\''+c+'\')">'+c+'</button>' }).join('');
    tags.dataset.done='1';
  } else if(tags){
    tags.querySelectorAll('.tag').forEach(function(b){ b.classList.toggle('on', b.textContent===(filter||'Все')) });
  }
  var list=PRODUCTS.filter(function(p){ return !filter||filter==='Все'||p.cat===filter });
  wrap.innerHTML=list.map(productCard).join('');
}

function renderHits(){
  var wrap=document.getElementById('hits'); if(!wrap)return;
  wrap.innerHTML=PRODUCTS.filter(function(p){return p.hit}).map(productCard).join('');
}

function renderCart(){
  var wrap=document.getElementById('cartBox'); if(!wrap)return;
  var c=cartGet(), ids=Object.keys(c);
  if(!ids.length){
    wrap.innerHTML='<div class="empty">🛒 Корзина пуста<br><br><a class="btn" href="catalog.html">Перейти в каталог</a></div>';
    var f2=document.getElementById('orderForm'); if(f2)f2.style.display='none';
    var t2=document.getElementById('cartTotal'); if(t2)t2.textContent='';
    return;
  }
  var rows=ids.map(function(id){
    var p=PRODUCTS.find(function(x){return x.id===id}); if(!p)return '';
    return '<tr><td>'+p.ic+' '+p.name+'</td>'+
      '<td><span class="qty"><button onclick="cartDec(\''+id+'\')">−</button><b>'+c[id]+'</b><button onclick="cartAdd(\''+id+'\')">+</button></span></td>'+
      '<td class="price">'+fmt(p.price*c[id])+'</td>'+
      '<td><button class="btn gray" style="padding:8px 12px;font-size:13px" onclick="cartDel(\''+id+'\')">✕</button></td></tr>';
  }).join('');
  wrap.innerHTML='<table class="tbl"><thead><tr><th>Товар</th><th>Кол-во</th><th>Сумма</th><th></th></tr></thead><tbody>'+rows+'</tbody></table>';
  var t=document.getElementById('cartTotal'); if(t)t.innerHTML='Итого: <span class="total-row">'+fmt(cartSum())+'</span> <small style="color:var(--mut)">(доставка — бесплатно от 2 бутылей)</small>';
  var f=document.getElementById('orderForm'); if(f)f.style.display='grid';
}

function submitOrder(ev){
  ev.preventDefault();
  var f=ev.target;
  var order={
    num:'KV-'+String(Date.now()).slice(-6),
    name:f.name.value.trim(), phone:f.phone.value.trim(), addr:f.addr.value.trim(),
    when:f.when.value, comment:f.comment.value.trim(),
    items:cartGet(), sum:cartSum(), time:new Date().toISOString()
  };
  try{
    var all=JSON.parse(localStorage.getItem('kv_shop_orders'))||[];
    all.push(order); localStorage.setItem('kv_shop_orders', JSON.stringify(all));
  }catch(e){}
  cartClear();
  var box=document.getElementById('cartDone');
  box.style.display='block';
  box.innerHTML='<div class="ok-box"><div class="big">✅</div><h2 style="margin:8px 0 6px">Заказ '+order.num+' принят!</h2>'+
    '<p style="color:var(--mut)">Мы позвоним на номер '+order.phone+' для подтверждения.<br>'+
    'Это прототип — заявка сохранена на устройстве, подключение к базе будет на следующем шаге.</p>'+
    '<br><a class="btn ok" href="catalog.html">Заказать ещё</a></div>';
  document.getElementById('cartBox').innerHTML='';
  var t=document.getElementById('cartTotal'); if(t)t.textContent='';
  var ff=document.getElementById('orderForm'); if(ff)ff.style.display='none';
  box.scrollIntoView({behavior:'smooth'});
}

document.addEventListener('DOMContentLoaded', function(){
  cartBadge();
  renderCatalog();
  renderHits();
  renderCart();
});
