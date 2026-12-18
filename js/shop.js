'use strict';
/* ============================================================
   «КАРАВАН» — витрина. Реальные данные из базы приложения.
   Каталог/скидки/промокоды/отзывы/объявления читаются из RTDB,
   заказы пишутся в /kv/orders (видны в приложении).
   ============================================================ */

var FB_DB = 'https://karavanvoda-default-rtdb.firebaseio.com';
var FB_SECRET = 'tjJmD55bCxynpwz4jshqk7g3eKHvX6kVTTb9DSH5';
/* Диспетчерская (с офиц. сайта karavanvoda.ru) */
var TEL = '+79640053282';
var TEL_HUMAN = '8 (964) 005-32-82';
var DISP_SHORT = '3-28-2';
var ORDERS_KEY = 'kv_web_orders';
var ADDR_KEY = 'kv_web_addr';
var STATUS_MAP = {pending:'⏳ Ожидает', processing:'🚚 В доставке', delivered:'✅ Доставлен', cancelled:'❌ Отменён'};
function orderStatusText(s){ return STATUS_MAP[s] || s || '⏳ Ожидает' }

/* Базовый каталог — как в приложении (PRODUCTS в index.html) */
var BASE_PRODUCTS = [
  {id:'bottle_first',  cat:'Вода',  name:'Бутыль 19 л (первая)', price:600, isBottle:true,  img:'https://static.tildacdn.com/tild3135-6162-4634-a330-656539393762/001.png', desc:'Первая бутыль 19 литров чистой воды'},
  {id:'bottle_repeat', cat:'Вода',  name:'Замена бутыли 19 л',   price:150, isBottle:true,  img:'https://static.tildacdn.com/tild3135-6162-4634-a330-656539393762/001.png', desc:'Замена пустой бутыли на полную'},
  {id:'pump_mech',     cat:'Помпы', name:'Помпа механическая',   price:400, isBottle:false, img:'https://static.tildacdn.com/tild6632-3538-4031-a664-353438393363/002.png', desc:'Механическая помпа для бутыли'},
  {id:'pump_elec',     cat:'Помпы', name:'Помпа электронная',    price:500, isBottle:false, img:'https://static.tildacdn.com/tild3265-3030-4461-a338-633030353461/004.png', desc:'Электронная помпа с кнопкой'},
  {id:'pump_vip',      cat:'Помпы', name:'Помпа VIP',            price:600, isBottle:false, img:'https://static.tildacdn.com/tild3265-3030-4461-a338-633030353461/004.png', desc:'Премиальная помпа VIP'}
];

var LIVE = {products:[], disc:{}, promos:{}, reviews:[], ann:[]};
var CART_KEY = 'kv_shop_cart';
var appliedPromo = null;

/* ---------- RTDB ---------- */
function fbGet(path){
  return fetch(FB_DB + '/kv/' + path + '.json?auth=' + FB_SECRET, {cache:'no-store'})
    .then(function(r){ return r.json() });
}
function fbPut(path, val){
  return fetch(FB_DB + '/kv/' + path + '.json?auth=' + FB_SECRET, {
    method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify(val)
  }).then(function(r){ if(!r.ok) throw new Error('HTTP '+r.status); return true });
}

function loadLive(cb){
  var done = 0, fin = function(){ done++; if(done>=5 && cb) cb() };
  fbGet('customProducts').then(function(v){ if(Array.isArray(v)) LIVE.products=v.filter(Boolean); fin() }).catch(fin);
  fbGet('discounts').then(function(v){ if(v&&typeof v==='object') LIVE.disc=v; fin() }).catch(fin);
  fbGet('promos').then(function(v){ if(v&&typeof v==='object') LIVE.promos=v; fin() }).catch(fin);
  fbGet('reviews').then(function(v){ if(Array.isArray(v)) LIVE.reviews=v.filter(function(x){return x&&x.text}); fin() }).catch(fin);
  fbGet('announcements').then(function(v){ if(Array.isArray(v)) LIVE.ann=v.filter(Boolean); fin() }).catch(fin);
}

function allProducts(){ return BASE_PRODUCTS.concat(LIVE.products) }
function prodById(id){ var a=allProducts(); for(var i=0;i<a.length;i++){ if(a[i].id===id) return a[i] } return null }
function discPct(id){ var d=+LIVE.disc[id]||0; return d>0?Math.min(d,99):0 }
function effPrice(p){ var k=discPct(p.id); return k?Math.round(p.price*(1-k/100)):p.price }

/* ---------- корзина ---------- */
function cartGet(){ try{ return JSON.parse(localStorage.getItem(CART_KEY))||{} }catch(e){ return {} } }
function cartSet(c){ try{ localStorage.setItem(CART_KEY, JSON.stringify(c)) }catch(e){} cartBadge(); }
function cartCount(){ var c=cartGet(),n=0; for(var k in c) n+=c[k]; return n }
function cartEntries(){
  var c=cartGet(), out=[];
  for(var id in c){
    var p=prodById(id);
    if(p&&c[id]>0) out.push({p:p, q:c[id]});
  }
  return out;
}
function cartAdd(id){ var c=cartGet(); c[id]=(c[id]||0)+1; cartSet(c); toast('Добавлено: '+(prodById(id)||{}).name); if(window.rerender) rerender(); }
function cartDec(id){ var c=cartGet(); if(!c[id])return; c[id]--; if(c[id]<=0) delete c[id]; cartSet(c); if(window.rerender) rerender(); }
function cartDel(id){ var c=cartGet(); delete c[id]; cartSet(c); if(window.rerender) rerender(); }
function cartClear(){ cartSet({}); if(window.rerender) rerender(); }
function cartSubtotal(){ return cartEntries().reduce(function(s,e){ return s+effPrice(e.p)*e.q },0) }
function bottlesInCart(){ return cartEntries().filter(function(e){ return e.p.isBottle }).reduce(function(s,e){ return s+e.q },0) }

/* расчёт — 1:1 с приложением: надбавка за этаж, промокод */
function calcOrder(floor){
  var sub = cartSubtotal();
  var bc = bottlesInCart();
  var fl = parseInt(floor,10)||1;
  var fs = fl>2 && bc>0 ? bc*50 : 0;
  var disc = 0;
  if(appliedPromo) disc = appliedPromo.type==='percent' ? Math.round(sub*appliedPromo.discount/100) : appliedPromo.discount;
  var total = Math.max(0, sub+fs-disc);
  return {sub:sub, bottles:bc, floorSurcharge:fs, discount:disc, total:total};
}

function fmt(n){ return (n||0).toLocaleString('ru-RU')+' ₽' }
function toast(msg){
  var t=document.createElement('div'); t.className='toast'; t.textContent=msg;
  document.body.appendChild(t); setTimeout(function(){ t.remove() },2400);
}
function cartBadge(){
  var el=document.getElementById('cartN'); if(!el) return;
  var n=cartCount(); el.textContent=n; el.style.display=n?'flex':'none';
}

/* ---------- рендер ---------- */
function productCard(p){
  var k=discPct(p.id), pr=effPrice(p);
  var img=p.img ? '<img src="'+p.img+'" alt="'+p.name+'">' : '<span style="font-size:52px">💧</span>';
  return '<div class="card pd">'+
    '<div class="ph">'+img+'</div>'+
    (k?'<span class="off">−'+k+'%</span>':'')+
    '<h3>'+p.name+'</h3>'+
    '<div class="ds">'+(p.desc||'')+'</div>'+
    '<div class="row"><span class="price">'+(k?'<span class="old">'+fmt(p.price)+'</span>':'')+fmt(pr)+' <small>/ шт</small></span>'+
    '<button class="btn add" onclick="cartAdd(\''+p.id+'\')">В корзину</button></div>'+
  '</div>';
}

function renderCatalog(filter){
  var wrap=document.getElementById('catalog'); if(!wrap) return;
  var prods=allProducts();
  var cats=['Все'];
  prods.forEach(function(p){ if(p.cat && cats.indexOf(p.cat)<0) cats.push(p.cat) });
  var tags=document.getElementById('tags');
  if(tags){
    if(!tags.dataset.done){
      tags.innerHTML=cats.map(function(c){ return '<button class="tag" data-c="'+c+'" onclick="renderCatalog(\''+c+'\')">'+c+'</button>' }).join('');
      tags.dataset.done='1';
    }
    tags.querySelectorAll('.tag').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-c')===(filter||'Все')) });
  }
  wrap.innerHTML=prods.filter(function(p){ return !filter||filter==='Все'||p.cat===filter })
    .map(productCard).join('') || '<div class="empty">Товаров пока нет</div>';
}

function renderAnn(){
  var w=document.getElementById('annBox'); if(!w) return;
  var a=LIVE.ann[LIVE.ann.length-1];
  if(!a){ w.style.display='none'; return }
  w.style.display='block';
  w.innerHTML='<b>📢 Объявление:</b> '+(a.text||a.title||'');
}

function renderReviews(){
  var w=document.getElementById('revBox'); if(!w) return;
  var list=LIVE.reviews.slice(-6).reverse();
  if(!list.length){ w.closest('.sec').style.display='none'; return }
  w.innerHTML=list.map(function(r){
    var st='★★★★★'.slice(0, Math.max(1,Math.min(5,+r.stars||5)));
    return '<div class="card rev"><div class="stars">'+st+'</div><p>«'+r.text+'»</p>'+
      '<div class="who"><div class="av">👤</div><div><b>'+(r.from||'Клиент')+'</b><span>'+(r.date||'')+'</span></div></div></div>';
  }).join('');
}

function applyPromo(){
  var inp=document.getElementById('promoCode'), msg=document.getElementById('promoMsg');
  if(!inp) return;
  var code=(inp.value||'').trim().toUpperCase();
  if(!code) return;
  var p=LIVE.promos[code];
  if(!p){ msg.className='promo-err'; msg.textContent='Промокод не найден'; appliedPromo=null; if(window.rerender) rerender(); return }
  appliedPromo={code:code, type:p.type||'fixed', discount:+p.discount||0, uid6:p.uid6||''};
  msg.className='promo-ok';
  msg.textContent='Промокод применён: '+(appliedPromo.type==='percent'?appliedPromo.discount+'%':fmt(appliedPromo.discount));
  if(window.rerender) rerender();
}

/* ---------- заказ → база приложения ---------- */
function buildOrder(f){
  var c=calcOrder(f.floor.value);
  var dtt=f.dtime.value;
  var dtText={asap:'Как можно скорее',morning:'9:00–12:00',afternoon:'12:00–15:00',evening:'15:00–17:00'}[dtt]||'Как можно скорее';
  var entries=cartEntries();
  return {
    id: Date.now(),
    orderNumber: 'КВ-'+String(Date.now()).slice(-6),
    userId: null, webUser: (wuSess()||{}).phone||null, userName: 'Сайт: '+((f.elements.name.value||'').trim()||(wuSess()||{}).name||'Гость'), userPhone: (f.elements.phone.value||'').trim(),
    items: entries.map(function(e){ return {id:e.p.id, name:e.p.name, price:effPrice(e.p), quantity:e.q, icon:e.p.isBottle?'💧':'🫗'} }),
    address:{street:f.street.value.trim(), house:f.house.value.trim(), apartment:f.apartment.value.trim(),
             entrance:f.entrance.value.trim(), floor:f.floor.value, doorCode:f.doorcode.value.trim(), quarter:''},
    comment: (f.comment.value||'').trim(),
    deliveryTime: dtText,
    subtotal:c.sub, floorSurcharge:c.floorSurcharge, discount:c.discount,
    promoCode: appliedPromo&&c.discount>0?appliedPromo.code:'', promoUid: appliedPromo&&c.discount>0?appliedPromo.uid6:'',
    total:c.total,
    status:'pending', statusTs:Date.now(), _ts:Date.now(),
    assignedCourier:null, courierName:null, courierUid:null, rating:null, reviewed:false,
    paymentMethod: (f.querySelector('input[name=pay]:checked')||{}).value==='card'?'card':'cash',
    createdAt:new Date().toISOString(), date:new Date().toLocaleString('ru-RU'),
    bonusEarned:0, source:'web'
  };
}

/* история заказов с живым статусом из базы */
function drawOrders(wrap, local){
  if(!local.length){
    wrap.innerHTML='<div class="empty">📦 Заказов пока нет<br><br><a class="btn" href="catalog.html">Сделать первый заказ</a></div>';
    return;
  }
  wrap.innerHTML='<div class="orders-track"><div class="track-hint">Статусы обновляются live из нашей системы</div>'+local.map(function(o){
    var stv=o.liveStatus||o.status;
    var st=orderStatusText(stv);
    var cls=stv==='delivered'?'st-ok':stv==='cancelled'?'st-bad':stv==='processing'?'st-run':'st-wait';
    var items=(o.items||[]).map(function(it){ return it.name+' × '+it.quantity }).join(', ');
    var ad=o.address||{};
    var addr=[ad.street,ad.house,ad.apartment?('кв. '+ad.apartment):'',ad.floor?('эт. '+ad.floor):''].filter(Boolean).join(', ');
    return '<div class="card ord">'+
      '<div class="ord-top"><b>'+o.num+'</b><span class="badge-st '+cls+'">'+st+'</span></div>'+
      '<div class="ord-date">'+(o.date||'')+' · '+fmt(o.total)+(o.when?' · '+o.when:'')+'</div>'+
      '<div class="ord-items">'+items+'</div>'+
      '<div class="ord-addr">📍 '+addr+'</div>'+
      (o.courierName?'<div class="ord-addr">🚚 Курьер: '+o.courierName+'</div>':'')+
      '<div class="ord-actions"><button class="btn add" onclick="repeatOrder('+o.id+')">🔁 Повторить заказ</button>'+
      '<a class="btn ghost" href="tel:'+TEL+'">Позвонить</a></div>'+
    '</div>';}).join('')+'</div>';
}
function phoneDigits(v){ return String(v||'').replace(/\D/g,'') }
function renderOrders(){
  var wrap=document.getElementById('ordersList'); if(!wrap) return;
  var local=getWebOrders();
  var sess=wuSess();
  var myPhone=phoneDigits(sess?sess.phone:(function(){ try{ return localStorage.getItem('kv_web_phone')||'' }catch(e){ return '' } })());
  drawOrders(wrap,local);
  /* история из базы: все заказы этого клиента (по профилю или номеру) — на любом устройстве */
  fbGet('orders').then(function(all){
    if(!Array.isArray(all)) return;
    var byId={}; local.forEach(function(o){ byId[o.id]=o });
    all.forEach(function(x){
      if(!x||!x.id) return;
      var mine=(sess&&x.webUser===sess.phone)||(myPhone&&phoneDigits(x.userPhone)===myPhone);
      if(!mine) return;
      if(!byId[x.id]){
        byId[x.id]={id:x.id, num:x.orderNumber, total:x.total, date:x.date, when:x.deliveryTime,
          items:x.items||[], address:x.address||{}, status:x.status, phone:x.userPhone,
          courierName:x.courierName||'', liveStatus:x.status};
        local.push(byId[x.id]);
      }else{
        var cur=byId[x.id];
        cur.liveStatus=x.status;
        cur.courierName=x.courierName||'';
        if(!cur.num&&x.orderNumber) cur.num=x.orderNumber;
        if(x.status==='delivered'&&!cur.items.length&&Array.isArray(x.items)) cur.items=x.items;
      }
    });
    local.sort(function(a,b){ return b.id-a.id });
    try{ localStorage.setItem(ORDERS_KEY, JSON.stringify(local.slice(0,40))) }catch(e){}
    drawOrders(wrap,local);
  }).catch(function(){});
}
function sendOrderToCloud(order, ok, fail){
  var p = fbGet('orders').then(function(orders){
    if(!Array.isArray(orders)) orders=[];
    orders.push(order);
    return fbPut('orders', orders);
  }).then(function(){
    return fbPut('mt/orders', Date.now());  /* хук: приложение увидит новый заказ */
  });
  p.then(ok, fail);
}

function submitOrder(ev){
  ev.preventDefault();
  var f=ev.target;
  var btn=f.querySelector('button[type=submit]');
  if(btn){ btn.disabled=true; btn.textContent='Отправляем…' }
  var order=buildOrder(f);
  sendOrderToCloud(order, function(){
    showOrderDone(order);
  }, function(){
    /* резерв: не теряем заказ */
    try{
      var q=JSON.parse(localStorage.getItem('kv_pending_orders'))||[];
      q.push(order); localStorage.setItem('kv_pending_orders', JSON.stringify(q));
    }catch(e){}
    if(btn){ btn.disabled=false; btn.textContent='✅ Оформить заказ' }
    toast('Нет связи с сервером — заказ сохранён, попробуйте ещё раз или позвоните');
  });
}

function saveOrderLocal(order){
  try{
    var q=JSON.parse(localStorage.getItem(ORDERS_KEY))||[];
    q.unshift({id:order.id, num:order.orderNumber, total:order.total, date:order.date, when:order.deliveryTime,
      items:order.items, address:order.address, status:order.status, phone:order.userPhone});
    localStorage.setItem(ORDERS_KEY, JSON.stringify(q.slice(0,40)));
    localStorage.setItem(ADDR_KEY, JSON.stringify(order.address));
    try{ localStorage.setItem('kv_web_name', order.userName.replace(/^Сайт:\s*/,'')); }catch(e){}
    try{ localStorage.setItem('kv_web_phone', order.userPhone); }catch(e){}
  }catch(e){}
}
function getWebOrders(){ try{ return JSON.parse(localStorage.getItem(ORDERS_KEY))||[] }catch(e){ return [] } }
function getSavedAddr(){ try{ return JSON.parse(localStorage.getItem(ADDR_KEY))||null }catch(e){ return null } }
function repeatOrder(id){
  var o=getWebOrders().find(function(x){ return x.id===id });
  if(!o) return;
  var c={};
  (o.items||[]).forEach(function(it){ c[it.id]=it.quantity });
  cartSet(c);
  toast('Товары добавлены в корзину — проверьте и оформите');
  setTimeout(function(){ location.href='cart.html' },600);
}
function pushOrderToProfile(order){
  if(!wuSess()) return;
  wuUpdate(function(p){
    p.orders=p.orders||[];
    var ex=p.orders.some(function(o){ return o.id===order.id });
    if(!ex) p.orders.unshift({id:order.id, num:order.orderNumber, total:order.total, date:order.date, when:order.deliveryTime,
      items:order.items, address:order.address, status:order.status, phone:order.userPhone});
    if(p.orders.length>30) p.orders.length=30;
  }).catch(function(){});
  wuSaveAddr(order.address).catch(function(){});
}
function showOrderDone(order){
  saveOrderLocal(order);
  pushOrderToProfile(order);
  cartClear();
  var done=document.getElementById('cartDone'), box=document.getElementById('cartBox'), ff=document.getElementById('orderForm'), tt=document.getElementById('cartTotal');
  if(ff) ff.style.display='none';
  if(tt) tt.innerHTML='';
  if(box) box.innerHTML='';
  if(!done) return;
  done.style.display='block';
  done.innerHTML='<div class="ok-box"><div class="big">✅</div>'+
    '<h2 style="margin:8px 0 6px">Заказ '+order.orderNumber+' принят!</h2>'+
    '<p style="color:var(--mut)">Сумма: <b style="color:var(--text)">'+fmt(order.total)+'</b> · '+order.deliveryTime+'</p>'+
    '<p style="margin-top:8px">Статус всегда видно на странице «Мои заказы».</p>'+
    '<br><a class="btn" href="orders.html">Мои заказы</a> <a class="btn ghost" href="catalog.html">Заказать ещё</a></div>';
  done.scrollIntoView({behavior:'smooth'});
}

/* ---------- init ---------- */
document.addEventListener('DOMContentLoaded', function(){
  cartBadge();
  startAuto();
  if(window.pageInit) pageInit();
  loadLive(function(){
    if(window.pageInitLive) pageInitLive();
    if(window.rerender) rerender();
  });
  /* повторная отправка неотправленных заказов */
  try{
    var q=JSON.parse(localStorage.getItem('kv_pending_orders'))||[];
    if(q.length){
      var rest=[];
      q.forEach(function(o){
        sendOrderToCloud(o, function(){}, function(){ rest.push(o) });
      });
      setTimeout(function(){ localStorage.setItem('kv_pending_orders', JSON.stringify(rest)) }, 4000);
    }
  }catch(e){}
});

/* ---------- профиль с паролем (/kv/webusers) ---------- */
var SESS_KEY='kv_web_sess';
function normPhone(v){
  var d=String(v||'').replace(/\D/g,'');
  if(d.length===11&&d[0]==='8') d='7'+d.slice(1);
  if(d.length===10) d='7'+d;
  return (d.length===11&&d[0]==='7')?d:'';
}
function sha256hex(str){
  try{
    if(window.crypto&&crypto.subtle&&crypto.subtle.digest&&window.TextEncoder){
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode('kv::'+str)).then(function(b){
        return Array.prototype.map.call(new Uint8Array(b),function(x){ return ('0'+x.toString(16)).slice(-2) }).join('');
      });
    }
  }catch(e){}
  var h=5381, i=str.length;
  while(i){ h=(h*33)^str.charCodeAt(--i) }
  return Promise.resolve('fnv'+(h>>>0).toString(16));
}
function wuSess(){ try{ return JSON.parse(localStorage.getItem(SESS_KEY))||null }catch(e){ return null } }
function wuSetSess(v){ try{ if(v) localStorage.setItem(SESS_KEY,JSON.stringify(v)); else localStorage.removeItem(SESS_KEY) }catch(e){} }
function wuFetch(phone){
  return fbGet('webusers/'+phone).then(function(v){
    if(!v||!v.phone) throw new Error('no profile');
    return v;
  });
}
function wuRegister(name, phoneRaw, pass){
  var ph=normPhone(phoneRaw);
  if(!ph) return Promise.reject('Введите телефон в формате +7 XXX XXX-XX-XX');
  if(!(name||'').trim()) return Promise.reject('Введите имя');
  if(!pass||pass.length<4) return Promise.reject('Пароль — минимум 4 символа');
  return wuFetch(ph).then(function(){
    throw 'Профиль с этим номером уже есть — войдите';
  },function(){
    return sha256hex(pass).then(function(h){
      var p={name:(name||'').trim(), phone:ph, pass:h, addrs:[], orders:[], createdAt:Date.now()};
      return fbPut('webusers/'+ph, p).then(function(){ wuSetSess({phone:ph, name:p.name}); return p });
    });
  });
}
function wuLogin(phoneRaw, pass){
  var ph=normPhone(phoneRaw);
  if(!ph) return Promise.reject('Введите телефон');
  return wuFetch(ph).then(function(p){
    return sha256hex(pass||'').then(function(h){
      if(h!==p.pass) throw 'Неверный пароль';
      wuSetSess({phone:ph, name:p.name});
      return p;
    });
  },function(){
    throw 'Профиль не найден — зарегистрируйтесь';
  });
}
function wuLogout(){ wuSetSess(null) }
function wuUpdate(fn){
  var s2=wuSess(); if(!s2) return Promise.reject('no session');
  return wuFetch(s2.phone).then(function(p){ fn(p); return fbPut('webusers/'+s2.phone, p).then(function(){ return p }) });
}
function wuSaveAddr(addr){
  return wuUpdate(function(p){
    p.addrs=p.addrs||[];
    var ex=p.addrs.some(function(a){ return a.street===addr.street&&a.house===addr.house&&(a.apartment||'')===(addr.apartment||'') });
    if(!ex) p.addrs.unshift(addr);
    if(p.addrs.length>6) p.addrs.length=6;
  });
}

/* ---------- админ-панель (/kv/webadmin) ---------- */
var ADM_KEY='kv_web_admin';
function admSess(){ try{ return localStorage.getItem(ADM_KEY)==='1' }catch(e){ return false } }
function admSetSess(on){ try{ if(on) localStorage.setItem(ADM_KEY,'1'); else localStorage.removeItem(ADM_KEY) }catch(e){} }
function admExists(){ return fbGet('webadmin').then(function(v){ return !!(v&&v.pass) }) }
function admSetup(pass){
  if(!pass||pass.length<5) return Promise.reject('Пароль — минимум 5 символов');
  return admExists().then(function(ex){
    if(ex) throw 'Админ уже создан';
    return sha256hex(pass).then(function(h){ return fbPut('webadmin',{pass:h, createdAt:Date.now()}) });
  });
}
function admLogin(pass){
  return fbGet('webadmin').then(function(v){
    if(!v||!v.pass) throw 'Админ не создан — задайте пароль';
    return sha256hex(pass||'').then(function(h){
      if(h!==v.pass) throw 'Неверный пароль';
      admSetSess(true);
      return true;
    });
  });
}
function admLogout(){ admSetSess(false) }
/* сохранить заказы обратно в базу + хук для приложения */
function admSaveOrders(orders){
  return fbPut('orders', orders).then(function(){ return fbPut('mt/orders', Date.now()) });
}

/* ---------- v5: бургер-меню, автообновление, проверка версии ---------- */
var SITE_REV=5;
function initBurger(){
  var b=document.getElementById('burger'); if(!b) return;
  b.addEventListener('click', function(){
    var nav=document.querySelector('.hd nav'); if(!nav) return;
    var open=nav.classList.toggle('open');
    if(b.classList) b.classList[open?'add':'remove']('open');
  });
}
function autoTick(){
  try{ cartBadge() }catch(e){}
  if(document.getElementById('ordersList')&&typeof renderOrders==='function'){ try{ renderOrders() }catch(e){} }
  if(document.getElementById('annBox')&&typeof renderAnn==='function'){ try{ renderAnn() }catch(e){} }
  if(document.getElementById('revBox')&&typeof renderReviews==='function'){ try{ renderReviews() }catch(e){} }
}
function startAuto(){
  initBurger();
  setInterval(autoTick, 25000);
  setInterval(function(){
    fbGet('siteRev').then(function(v){
      v=+v||0;
      if(v>SITE_REV && !document.getElementById('kvUpdBar')){
        var bar=document.createElement('div');
        bar.id='kvUpdBar';
        var sp=document.createElement('span'); sp.textContent='Доступна новая версия сайта';
        var bt=document.createElement('button'); bt.textContent='Обновить';
        bt.addEventListener('click', function(){ location.reload() });
        bar.appendChild(sp); bar.appendChild(bt);
        document.body.appendChild(bar);
      }
    }).catch(function(){});
  }, 60000);
}
