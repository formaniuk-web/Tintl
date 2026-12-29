// Адреса вашого сервера (оплата, AI-бот). Ключі провайдера зберігаються ТІЛЬКИ на сервері.
const API_URL='';
// true: можна імітувати оплату й ТТН для перевірки. Перед запуском поставте false.
const TEST=true;
// Номер картки для переказів (тільки номер: без терміну дії та CVV!). Порожньо = тестовий режим.
const CARD='5457 0825 2048 4283';
const PRICE={top:170,bot:120};
// ВСТАВ СЮДИ токен від BotFather, між лапками
const TG_TOKEN='';
const TG_CHAT_ID='6061314450';
// Адреса AI-бота на сервері (див. bot-server.ts). Порожньо = прості відповіді.
const BOT_URL='https://flfcrgzdquptjkpjxrxp.supabase.co/functions/v1/smooth-task';
// Зберігається не сам код адміністратора, а його хеш SHA-256.
const ADMIN_HASH='ebabc62b14bb46a763fc9755e6da4ef0ead184901f1fdfecb588f9769ecfd543';
let isAdmin=false, taps=0, ask=false;
const sha=async t=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))].map(b=>b.toString(16).padStart(2,'0')).join('');
// 102, 103 = відмова одержувача; 9, 10, 11 = отримано
const NO=['102','103'], GOT=['9','10','11'];
const KEY='tintl2', H=36e5;
let db={shop:'',goods:[],orders:[],lang:'uk',mute:false};
let company=null, popped=0, chat=null, draft={img:[],size:[],label:[]}, lastTab='';
const idb=()=>new Promise((ok,no)=>{const r=indexedDB.open(KEY,1);r.onupgradeneeded=()=>r.result.createObjectStore('s');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function load(){
 let d;try{const c=await idb();d=await new Promise(ok=>{const r=c.transaction('s').objectStore('s').get('db');r.onsuccess=()=>ok(r.result);r.onerror=()=>ok()})}catch(e){}
 try{d=d||JSON.parse(localStorage.getItem(KEY))}catch(e){}
 db=Object.assign(db,d||{});db.chats=db.chats||{};
}
let tab='cat', q='', cat='', buying=null, paying=null;
const L=(u,e)=>db.lang==='uk'?u:e;
const CATS={c:['Одяг','Clothing'],p:['Запчастини','Parts'],a:['Аксесуари','Accessories']};
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const save=async()=>{try{const c=await idb();c.transaction('s','readwrite').objectStore('s').put(db,'db')}catch(e){try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e2){say(L('Не вдалося зберегти.','Could not save.'))}}};
const say=t=>$('msg').textContent=t;
const fee=p=>Math.round(p*5)/100;
const btn=(t,a,id,main)=>`<button class="${main?'main':''}" data-a="${a}" data-id="${id||''}">${t}</button>`;
const apply=p=>{const x=db.goods.find(x=>x.id===p.id),y=db.orders.find(x=>x.id===p.id);
 if(p.type==='fee'&&y&&(y.st==='wait'||y.st==='check'))y.st='paid';
 if(p.type==='top'&&x){x.until=Math.max(x.until,Date.now())+720*H;x.warned=false}
 if(p.type==='bot'&&x){x.bot=true;x.botUntil=Math.max(x.botUntil||0,Date.now())+720*H}};
async function npStatus(ttn,phone){
 const r=await fetch('https://api.novaposhta.ua/v2.0/json/',{method:'POST',body:JSON.stringify({apiKey:'',modelName:'TrackingDocument',calledMethod:'getStatusDocuments',methodProperties:{Documents:[{DocumentNumber:ttn,Phone:phone}]}})});
 const j=await r.json();if(!j.success||!j.data[0])throw Error('np');return j.data[0];
}
async function track(){
 for(const o of db.orders.filter(o=>o.st==='sent'&&o.ttn&&!o.test)){
  try{const d=await npStatus(o.ttn,o.tel||''),c=String(d.StatusCode);o.statusText=d.Status;
   if(GOT.includes(c))o.st='got';
   if(NO.includes(c)){o.st='no';o.refund='due'}
  }catch(e){}
 }
 render();save();
}
function admin(){
 const pays=(db.pays||[]).map((p,i)=>`<div class="card">💳 ${esc(p.title)} ${esc(p.payer||'')}<br>${btn(L('Гроші надійшли','Money received'),'approve',i,1)} ${`<button class="no" data-a="reject" data-id="${i}">${L('Гроші не надійшли','No money received')}</button>`}</div>`).join('');
 const no=db.orders.filter(o=>o.st==='no').map(o=>`<div class="card">🔔 ${L('Посилку не забрали у продавця ','Parcel not collected, seller: ')}<b>${esc(o.shop)}</b>: ${esc(o.name)}, ${L('ТТН','waybill')} ${esc(o.ttn)}<p>${o.refund==='done'?L('Комісію повернено.','Commission refunded.'):L('Поверніть комісію: ','Refund the commission: ')+fee(o.price)+L(' грн',' UAH')}</p>${o.refund==='done'?'':btn(L('Я повернув','I refunded'),'refund',o.id,1)}</div>`).join('');
 const box=(t,a)=>`<div class="card"><h3>${t} (${a.length})</h3>${a.join('')||'—'}</div>`;
 const total=db.orders.filter(o=>['paid','sent','got'].includes(o.st)).reduce((n,o)=>n+fee(o.price),0);
 return pays+no
 +box(L('Покупці','Buyers'),[...new Set(db.orders.map(o=>o.buyer))].map(b=>`<p>${esc(b)}</p>`))
 +box(L('Продавці','Sellers'),[...new Set([db.shop,...db.goods.map(g=>g.shop),...db.orders.map(o=>o.shop)].filter(Boolean))].map(n=>`<p>${esc(n)}${verified(n)?' ✅':''}</p>`))
 +box(L('Оголошення','Listings'),db.goods.map(g=>`<p>${esc(g.name)}, ${esc(g.shop)} ${btn(g.hidden?L('Показати','Show'):L('Приховати','Hide'),'mod',g.id)}</p>`))
 +box(L('Замовлення та комісії','Orders and fees'),db.orders.map(o=>`<p>${esc(o.name)}: ${o.price}, ${L('комісія','fee')} ${fee(o.price)}, ${o.st}</p>`))
 +`<div class="card"><b>${L('Комісій разом','Total fees')}: ${Math.round(total*100)/100} ${L('грн','UAH')}</b></div>`;
}
const verified=s=>db.orders.some(o=>o.shop===s&&o.st==='got');
let ac;
function beep(...notes){
 if(db.mute)return;
 try{ac=ac||new AudioContext();ac.resume();notes.forEach((f,i)=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+i*.09;o.frequency.value=f;g.gain.setValueAtTime(.12,t);g.gain.exponentialRampToValueAtTime(.001,t+.15);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.16)})}catch(e){}
}
const PRIVATE=[/(\d[\s().+-]*){9,}/,/UA\d{2}[\d\s]{10,}/i,/\S+@\S+\.\S+/,/(https?:|www\.|t\.me|@[a-z0-9_]{4,})/i,
 /(вул\.|вулиц|улиц|ул\.|просп|провул|переул|квартир|буд\.|відділенн|отделени|street)/i,/(мене звати|меня зовут|my name is|прізвище|фамили|паспорт|номер карт|картк[аи]\s*\d)/i,
 /[А-ЯІЇЄҐ][а-яіїєґ'’]+\s+[А-ЯІЇЄҐ][а-яіїєґ'’]+\s+[А-ЯІЇЄҐ][а-яіїєґ'’]+(ич|іч|вна|івна)/];
const isPrivate=t=>PRIVATE.some(r=>r.test(t));
function botAnswer(g,t){
 t=t.toLowerCase();
 const has=r=>r.test(t);
 if(has(/розмір|размер|size/)&&!g.sizes)return L('Розмір в оголошенні не вказано, запитайте продавця.','No size is listed, please ask the seller.');
 if(has(/матеріал|материал|склад|material/)&&!g.onlabel)return L('Матеріал не вказано. Ось опис: ','No material is listed. Description: ')+g.desc;
 if(has(/дяку|спасиб|thank/))return L('Будь ласка! Гарного дня.','You’re welcome! Have a nice day.');
 if(has(/бувай|побачення|пока$|свидания|bye/))return L('До побачення!','Goodbye!');
 if(has(/замов|заказ|купит|придба|order|buy/))return L('Натисніть «Замовити з доставкою» біля товару та заповніть форму.','Press “Order with delivery” on the item and fill in the form.');
 if(has(/наявн|налич|available|stock/))return L('Оголошення активне. Наявність підтвердить продавець.','The listing is active. The seller will confirm availability.');
 if(has(/поверн|возвр|обмін|обмен|return/))return L('Умови повернення та обміну уточніть у продавця.','Please ask the seller about returns and exchanges.');
 if(has(/знижк|скидк|дешевш|дешевле|торг|discount/))return L('Ціна в оголошенні: ','Listed price: ')+g.price+L(' грн. Про знижку запитайте продавця.',' UAH. Ask the seller about a discount.');
 if(has(/гарант|warranty/))return L('Про гарантію запитайте продавця.','Please ask the seller about the warranty.');
 if(has(/коли|когда|скільки днів|сколько дней|when|how long/))return L('Термін залежить від продавця та Нової пошти.','Timing depends on the seller and Nova Poshta.');
 if(has(/осін|осен|зим|літ|лето|весн|season|підійде|подойд|fit/))return L('Ось опис товару: ','Item description: ')+g.desc+(g.sizes?L(' Розміри: ',' Sizes: ')+g.sizes:'');
 if(has(/привіт|привет|добр|вітаю|здравств|hello|^hi/))return L('Добрий день! Що вас цікавить? Можна натиснути кнопку нижче.','Hello! What would you like to know? Tap a button below.');
 if(/цін|цен|price|скільки|сколько|коштує|стоит/.test(t))return g.price+L(' грн',' UAH');
 if(/розмір|размер|size/.test(t)&&g.sizes)return g.sizes;
 if(/склад|матер|бирк|тканин|ткан|material/.test(t)&&g.onlabel)return g.onlabel;
 if(/назв|name/.test(t))return g.name;
 if(/опис|характер|about/.test(t))return g.desc;
 if(/достав|оплат|delivery|pay/.test(t))return L('Доставка Новою поштою, оплата після огляду.','Nova Poshta delivery, pay after inspection.');
 return L('Я цього не знаю. Зверніться, будь ласка, до продавця.','I don’t know that. Please ask the seller.');
}
const QUICK=[['Добрий день!','Hello!'],['Яка ціна?','What is the price?'],['Який розмір?','What size?'],['З якого матеріалу?','What material?'],['Опис товару','About the item'],['Як доставка?','How is delivery?'],['Як замовити?','How to order?'],['Чи є в наявності?','Is it available?'],['Є знижка?','Any discount?'],['Чи можна повернути?','Can I return it?'],['Дякую!','Thank you!']];
const timeLeft=u=>{const m=Math.floor((u-Date.now())/6e4);return m>0?L(`Топ: ${Math.floor(m/1440)} д ${Math.floor(m%1440/60)} год ${m%60} хв`,`Top: ${Math.floor(m/1440)}d ${Math.floor(m%1440/60)}h ${m%60}m`):L('Топ закінчився','Top ended')};
const strip=a=>`<div class="strip">${a.map(u=>`<img src="${u}" alt="">`).join('')}</div>`;
const card=g=>{const top=g.until>Date.now(),rv=db.orders.filter(o=>o.good===g.id&&o.review);
 return `<div class="card ${top?'top':''}">${top?`<span class="tag">${L('Топ','Top')}</span>`:''}<img src="${g.img}" alt="" loading="lazy">${strip([...(g.imgs||[]).slice(1),...(g.extra||[])])}
 <h3>${esc(g.name)}: ${g.price} ${L('грн','UAH')}</h3><p>${esc(g.desc)}</p><small>${esc(g.shop)}${verified(g.shop)?' ✅':''}, ${L(...CATS[g.cat])}</small>
 ${rv.map(o=>`<p>💬 ${esc(o.review)}</p>`).join('')}
 <div class="row">${btn(L('Замовити з доставкою','Order with delivery'),'buy',g.id,1)}${btn(g.fav?'★':'☆','fav',g.id)}${btn(L('💬 Чат','💬 Chat'),'chat',g.id+':buyer')}${btn('🏪 '+esc(g.shop),'company',g.id)}</div></div>`};
const list=()=>db.goods.filter(g=>!g.hidden&&(!cat||g.cat===cat)&&g.name.toLowerCase().includes(q.toLowerCase())&&(tab!=='fav'||g.fav)).sort((a,b)=>(b.until>Date.now())-(a.until>Date.now())||!!b.fav-!!a.fav).map(card).join('')||`<div class="card">${L('Тут поки немає товарів.','No items here yet.')}</div>`;

function buyerOrder(o){
 let s={wait:L('Замовлення оформлено. Очікуйте на відправку.','Order placed. Waiting for shipment.'),check:L('Замовлення оформлено. Очікуйте на відправку.','Order placed. Waiting for shipment.'),paid:L('Замовлення оформлено. Очікуйте на відправку.','Order placed. Waiting for shipment.'),sent:L('Посилка в дорозі. Оплата після огляду.','On the way. Pay after inspection.'),got:L('Отримано','Received'),no:L('Не отримано','Not collected'),dead:L('Продавець не виходить на зв’язок. Замовлення анульовано.','The seller is not responding. Order cancelled.')}[o.st];
 let x='';
 if(o.st==='dead'){const alt=db.goods.filter(g=>g.cat===o.cat&&g.shop!==o.shop&&verified(g.shop));
  x=`<h4>${L('Схожі товари в перевірених продавців','Similar items from verified sellers')}</h4>`+(alt.map(card).join('')||`<p>${L('Поки таких немає.','None yet.')}</p>`)}
 if(o.st==='got'&&!o.review)x=`<select id="s${o.id}">${[5,4,3,2,1].map(n=>`<option value="${n}">${'★'.repeat(n)}</option>`).join('')}</select><input id="r${o.id}" placeholder="${L('Ваш відгук','Your review')}">${btn(L('Залишити відгук','Post review'),'review',o.id)}`;
 return `<div class="card"><h3>${esc(o.name)}: ${o.price} ${L('грн','UAH')}</h3><p>${badge(o)}</p><p>${s}</p>${o.ttn?`<p>📦 ${L('Ваша ТТН','Your waybill')}: <b>${esc(o.ttn)}</b></p>`:''}<p><small>${esc(o.statusText||'')}</small></p>${btn(L('💬 Чат','💬 Chat'),'chat',o.good+':buyer')}${x}</div>`;
}
function sellerOrder(o){
 const left=Math.max(0,Math.ceil((o.time+6*H-Date.now())/H));
 let x={dead:L('Анульовано: комісію не сплачено.','Cancelled: commission not paid.'),got:L('Нова пошта: посилку отримано.','Nova Poshta: parcel collected.'),no:L('Нова пошта: відмова від посилки. ','Nova Poshta: parcel refused. ')+(o.refund==='done'?L('Комісію повернено.','Commission refunded.'):L('Комісію буде повернено після перевірки.','Commission will be refunded after review.'))}[o.st]||'';
 if(o.st==='wait')x=`<p>${L(`Сплатіть комісію, щоб отримати дані покупця. Залишилось ${left} год.`,`Pay the fee to see buyer details. ${left} h left.`)}</p><div class="row">${btn(L('Сплатити ','Pay ')+fee(o.price)+L(' грн',' UAH'),'payfee',o.id,1)}${btn(L('Тест: минуло 6 год','Test: 6 h passed'),'expire',o.id)}</div>`;
 if(o.st==='check')x=`<p>${L('Перевіряємо оплату.','Checking the payment.')}</p>`;
 if(o.st==='paid')x=`<p>${esc(o.buyer)}</p><input id="t${o.id}" inputmode="numeric" placeholder="${L('ТТН, 14 цифр','Waybill, 14 digits')}">${btn(L('Відправлено','Shipped'),'sent',o.id,1)}`;
 if(o.st==='sent')x=`<p>${esc(o.buyer)}</p><p>${esc(o.statusText||'')}</p><p>${L('ТТН','Waybill')} ${esc(o.ttn)}. ${L('Статус перевіряє Нова пошта.','Status is checked with Nova Poshta.')}</p>`;
 return `<div class="card">🔔 <b>${L('У вас замовили: ','New order: ')}${esc(o.name)}</b> ${badge(o)}${x}</div>`;
}
const tg=(type,sum)=>{if(!TG_TOKEN)return;
 const names={fee:'комісія',top:'топ на місяць',bot:'бот-агент'};
 const text=type==='seller'?'Tintl: новий продавець.':type==='order'?`Tintl: нове замовлення на ${sum} грн.`:`Tintl: перевір поповнення. ${names[type]}, ${sum} грн.`;
 fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`,{method:'POST',body:new URLSearchParams({chat_id:TG_CHAT_ID,text})}).catch(()=>{});
};

const STATUS={wait:['Очікує оплати','Awaiting payment'],check:['Оплата перевіряється','Checking payment'],paid:['Оплачено, очікує відправки','Paid, awaiting shipment'],sent:['Відправлено','Shipped'],got:['Отримано','Received'],no:['Повернення комісії','Commission refund'],dead:['Анульовано','Cancelled']};
const badge=o=>`<span class="tag">${L(...STATUS[o.st])}</span>`;
const rating=n=>{const r=db.orders.filter(o=>o.shop===n&&o.stars);return r.length?'★ '+(r.reduce((a,o)=>a+o.stars,0)/r.length).toFixed(1)+' ('+r.length+')':L('Ще без оцінок','No ratings yet')};
const prof=n=>(db.profiles=db.profiles||{})[n]||{};
const profile=n=>`<div class="card">${prof(n).logo?`<img class="logo" src="${prof(n).logo}" alt="">`:''}<h3>${esc(n)}${verified(n)?' ✅':''}</h3><p>${esc(prof(n).desc||'')}</p><p>${rating(n)}. ${L('Оголошень','Listings')}: ${db.goods.filter(g=>g.shop===n&&!g.hidden).length}. ${L('Отриманих замовлень','Completed orders')}: ${db.orders.filter(o=>o.shop===n&&o.st==='got').length}</p></div>`;
function photos(){
 const names={img:L('Фото товару: від 1 до 5','Item photos: 1 to 5'),size:L('Таблиця розмірів (якщо є)','Size chart (optional)'),label:L('Бирка (якщо є)','Label (optional)')};
 return Object.keys(names).map(k=>`<label>${names[k]}<input type="file" accept="image/*" ${k==='img'?'multiple':''} data-k="${k}"></label><div class="strip">${draft[k].map((u,i)=>`<div class="ph"><img src="${u}" alt=""><br>${k==='img'?btn('←','ph',i+':left'):''}${btn('✕','ph',i+':'+k)}</div>`).join('')}</div>`).join('');
}
const calc=p=>p>0?`${L('Ціна товару','Price')}: ${p} ${L('грн','UAH')}<br>${L('Комісія Tintl','Tintl fee')}: ${fee(p)}<br><b>${L('Ви отримаєте','You receive')}: ≈${Math.round((p-fee(p))*100)/100} ${L('грн','UAH')}</b>`:L('Вкажіть ціну, комісія 5%.','Enter a price, 5% fee.');
function seller(){
 if(!db.shop)return `<div class="card"><h2>${L('Створіть компанію','Create a company')}</h2><input id="shop" placeholder="${L('Назва магазину','Shop name')}">${btn(L('Створити','Create'),'shop','',1)}</div>`;
 const mine=db.goods.filter(g=>g.shop===db.shop), f=(id,p,t='text')=>`<input id="${id}" type="${t}" placeholder="${p}">`;
 return `${profile(db.shop)}<div class="card"><label>${L('Логотип','Logo')}<input id="logo" type="file" accept="image/*"></label><textarea id="about" placeholder="${L('Опис компанії','About the company')}">${esc(prof(db.shop).desc||'')}</textarea>${btn(L('Зберегти профіль','Save profile'),'saveprof')}</div>${btn(L('Інший магазин (тест)','Another shop (test)'),'switch')}
 ${db.orders.filter(o=>o.shop===db.shop).map(sellerOrder).join('')}
 ${mine.map(g=>`<div class="card"><b>${esc(g.name)}</b> <small data-until="${g.until}">${timeLeft(g.until)}</small>${g.hidden?' ⛔':''}<div class="row">${btn('💬 '+(db.chats[g.id]||[]).length,'chat',g.id+':seller')}${btn(L('Топ на місяць: 170 грн','Top for a month: 170 UAH'),'feature','top:'+g.id)}${g.bot?'':btn(L('Бот-агент на місяць: 120 грн','Bot agent, month: 120 UAH'),'feature','bot:'+g.id)}</div></div>`).join('')}
 <div class="card"><h3>${L('Нове оголошення','New listing')}</h3>${f('name',L('Назва','Name'))}<select id="ncat">${Object.keys(CATS).map(k=>`<option value="${k}">${L(...CATS[k])}</option>`).join('')}</select>${f('price',L('Ціна, грн. Комісія 5%','Price, UAH. 5% fee'),'number')}
 <div id="calc" class="calc">${calc(0)}</div><div id="photos">${photos()}</div>
${f('sizes',L('Таблиця розмірів (якщо немає фото)','Size chart (if no photo)'))}${f('onlabel',L('Текст на бирці (якщо немає фото)','Label text (if no photo)'))}<textarea id="desc" placeholder="${L('Опис','Description')}"></textarea>
 <div class="row">${btn(L('Запропонувати опис','Suggest description'),'suggest')}${btn(L('Опублікувати','Publish'),'publish','',1)}</div></div>`;
}
function render(){
 db.goods.forEach(g=>{if(g.botUntil&&g.botUntil<Date.now())g.bot=false});
 db.orders.forEach(o=>{if(o.st==='wait'&&Date.now()-o.time>=6*H)o.st='dead'});
 document.documentElement.lang=db.lang;$('snd').textContent=db.mute?'🔇':'🔊';
 $('nav').innerHTML=[['cat','Каталог','Catalog'],['fav','Обране','Saved'],['orders','Мої покупки','My orders'],['sell','Продавець','Seller'],...(isAdmin?[['adm','Адмін','Admin']]:[])].map(([k,u,e])=>`<button class="${k===tab?'on':''}" data-a="tab" data-id="${k}">${L(u,e)}</button>`).join('');
 let h;
 if(ask)h=`<div class="card"><input id="code" type="password" placeholder="${L('Код адміністратора','Admin code')}">${btn(L('Увійти','Log in'),'login','',1)}${btn(L('Назад','Back'),'back')}</div>`;
 else if(chat){const x=db.goods.find(x=>x.id===chat.good);
  h=`<div class="card"><h3>💬 ${esc(x.name)}</h3>${x.bot?`<small>🤖 ${L('Бот-помічник відповідає за оголошенням','Assistant bot answers from the listing')}</small>`:''}${(db.chats[x.id]||[]).map(m=>`<div class="m ${m.who===chat.as?'me':''}">${m.who==='bot'?'🤖 ':''}${esc(m.text)}</div>`).join('')}${chat.as==='buyer'?`<div class="row">${QUICK.map(q=>btn(L(...q),'quick')).join('')}</div>`:''}<input id="text" maxlength="500" placeholder="${L('Повідомлення','Message')}"><div class="row">${btn(L('Надіслати','Send'),'send','',1)}${btn(L('Назад','Back'),'back')}</div></div>`}
 else if(company)h=profile(company)+db.goods.filter(g=>g.shop===company&&!g.hidden).map(card).join('')+btn(L('Назад','Back'),'back');
 else if(paying)h=`<div class="card"><h2>${paying.title}</h2><p>${CARD?L('Перекажіть точну суму на картку: ','Transfer the exact amount to card: ')+`<button class="cardnum" data-a="copy">${CARD} 📋</button>`+L('. Потім натисніть «Я оплатив». Послугу увімкне адміністратор після перевірки.','. Then press “I paid”. An admin activates it after checking.'):L('Картку для оплати ще не вказано.','No payment card set yet.')}</p>${paying.type!=='fee'?`<input id="payer" placeholder="${L('ПІБ платника','Payer full name')}">`:''}<div class="row">${API_URL?btn('Google Pay / Apple Pay','confirm','',1):''}${CARD?btn(L('Я оплатив','I paid'),'paid','',1):''}${TEST&&!CARD?btn(L('Тест без грошей','Test, no money'),'testpay'):''}${btn(L('Назад','Back'),'back')}</div></div>`;
 else if(buying)h=`<div class="card"><h2>${L('Оплата після огляду','Pay after inspection')}</h2>${[['fio','ПІБ','Full name'],['tel','Телефон','Phone'],['city','Місто та область','City and region'],['post','Відділення або поштомат','Branch or locker']].map(([i,u,e])=>`<input id="${i}" placeholder="${L(u,e)}">`).join('')}<div class="row">${btn(L('Оформити замовлення','Place order'),'order','',1)}${btn(L('Назад','Back'),'back')}</div></div>`;
 else if(tab==='sell')h=seller();
 else if(tab==='adm'&&isAdmin)h=admin();
 else if(tab==='orders')h=db.orders.map(buyerOrder).join('')||`<div class="card">${L('Покупок ще немає.','No orders yet.')}</div>`;
 else h=`<input id="q" placeholder="${L('Пошук','Search')}" value="${esc(q)}"><select id="cat"><option value="">${L('Усі категорії','All categories')}</option>${Object.keys(CATS).map(k=>`<option value="${k}" ${k===cat?'selected':''}>${L(...CATS[k])}</option>`).join('')}</select><div id="list">${list()}</div>`;
 $('view').innerHTML=h;
 if(popped){document.querySelector(`[data-a=fav][data-id="${popped}"]`)?.classList.add('pop');popped=0}
 const key=[tab,chat&&chat.good,buying,company,!!paying].join();if(key!==lastTab){lastTab=key;const e=$('view');e.classList.remove('fade');void e.offsetWidth;e.classList.add('fade')}
}
const readImg=f=>new Promise(res=>{const i=new Image();i.onload=()=>{const c=document.createElement('canvas'),k=Math.min(1,480/i.width);c.width=i.width*k;c.height=i.height*k;c.getContext('2d').drawImage(i,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',.7))};i.onerror=()=>res('');i.src=URL.createObjectURL(f)});
async function checkPays(){
 for(const p of [...(db.pays||[])])try{if((await(await fetch(API_URL+'/pay/'+p.pid)).json()).paid===true){apply(p);db.pays.splice(db.pays.indexOf(p),1);render();save()}}catch(e){}
}
document.addEventListener('change',async e=>{
 const k=e.target.dataset.k;if(!k)return;const box=$('photos'),files=[...e.target.files];box.insertAdjacentHTML('beforeend','<div class="load"></div>');
 for(const f of files){if(draft[k].length>=(k==='img'?5:1))break;const u=await readImg(f);if(u)draft[k].push(u)}
 box.innerHTML=photos();
});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='price'){$('calc').innerHTML=calc(+t.value);return}if(t.id==='q')q=t.value;else if(t.id==='cat')cat=t.value;else return;$('list').innerHTML=list()});
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('[data-a]');if(!b)return;
 const a=b.dataset.a,id=b.dataset.id,g=db.goods.find(x=>x.id==id),o=db.orders.find(x=>x.id==id),v=i=>$(i).value.trim();
 const fail=t=>{say(t);beep(220,180);scrollTo(0,0)};
 say('');beep(660);
 if(a==='suggest'){$('desc').value=[v('name'),v('onlabel'),v('sizes')].filter(Boolean).join('. ');return}
 if(a==='ask'){say('🤖 '+g.desc+' '+g.price+L(' грн',' UAH'));scrollTo(0,0);return}
 if(a==='sound')db.mute=!db.mute;
 if(a==='lang')db.lang=db.lang==='uk'?'en':'uk';
 if(a==='tab'){company=null;ask=false;tab=id;buying=paying=chat=null}
 if(a==='back')ask=false;
 if(a==='login'){if(await sha(v('code'))!==ADMIN_HASH)return fail(L('Неправильний код.','Wrong code.'));isAdmin=true;ask=false;tab='adm'}
 if(a==='back')company=null;
 if(a==='company'){company=g.shop;scrollTo(0,0)}
 if(a==='saveprof'){const t=v('about');if(isPrivate(t))return fail(L('Приберіть особисті дані з опису.','Remove personal data.'));const f=$('logo').files[0],p=prof(db.shop);db.profiles[db.shop]={desc:t,logo:f?await readImg(f):p.logo};say(L('Профіль збережено.','Profile saved.'))}
 if(a==='back')buying=paying=chat=null;
 if(a==='buy'){buying=g.id;scrollTo(0,0)}
 if(a==='fav'){g.fav=!g.fav;popped=g.id;beep(880,1320)}
 if(a==='order'){
  if(!v('fio')||!v('tel')||!v('city')||!v('post'))return fail(L('Заповніть усі поля.','Fill in all fields.'));
  const x=db.goods.find(x=>x.id===buying);
  db.orders.unshift({id:Date.now(),good:x.id,name:x.name,cat:x.cat,shop:x.shop,price:x.price,tel:v('tel').replace(/\D/g,''),city:v('city'),buyer:[v('fio'),v('tel'),v('city'),v('post')].join(', '),time:Date.now(),st:'wait'});
  buying=null;tab='orders';tg('order',x.price);say(L('Замовлення оформлено. Очікуйте на відправку.','Order placed. Waiting for shipment.'));beep(523,659,784,1046)}
 if(a==='shop'){if(!v('shop'))return fail(L('Введіть назву.','Enter a name.'));db.shop=v('shop');tg('seller')}
 if(a==='switch')db.shop='';
 if(a==='publish'){
  const price=+v('price');
  if(!v('name')||!(price>0)||!v('desc'))return fail(L('Заповніть назву, ціну та опис.','Fill in name, price and description.'));
  if(!draft.img.length)return fail(L('Додайте хоча б 1 фото товару.','Add at least 1 photo.'));
  if(!draft.size.length&&!v('sizes'))return fail(L('Додайте фото таблиці розмірів або впишіть її текстом.','Add a size chart photo or type it.'));
  if(!draft.label.length&&!v('onlabel'))return fail(L('Додайте фото бирки або впишіть її текст.','Add a label photo or type its text.'));
  if([v('name'),v('desc'),v('sizes'),v('onlabel')].some(isPrivate))return fail(L('В оголошенні є особисті дані.','The listing contains personal data.'));
  if(v('onlabel')&&!v('desc').toLowerCase().includes(v('onlabel').toLowerCase()))return fail(L('Опис не збігається з биркою.','Description doesn’t match the label.'));
  const item={id:Date.now(),shop:db.shop,name:v('name'),cat:v('ncat'),price,desc:v('desc'),sizes:v('sizes'),onlabel:v('onlabel'),until:Date.now()+72*H};
  item.img=draft.img[0];item.imgs=[...draft.img];item.extra=[...draft.size,...draft.label];draft={img:[],size:[],label:[]};db.goods.push(item);tab='cat';q=cat='';say(L('Опубліковано. 3 дні в топі.','Published. 3 days in top.'));beep(523,784,1046)}
 if(a==='payfee')paying={type:'fee',id:o.id,title:o.shop+': '+L('Комісія ','Commission ')+fee(o.price)+L(' грн',' UAH')};
 if(a==='feature'){const [type,gid]=id.split(':');paying={type,id:+gid,title:type==='top'?L('Топ на місяць, 170 грн','Top for a month, 170 UAH'):L('Бот-агент на місяць, 120 грн','Bot agent for a month, 120 UAH')};scrollTo(0,0)}
 if(a==='reject'&&isAdmin){const p=db.pays.splice(+id,1)[0],y=p&&db.orders.find(x=>x.id===p.id);if(y&&y.st==='check')y.st='wait';say(L('Оплату відхилено. Послугу не увімкнено.','Payment rejected. Nothing was activated.'))}
 if(a==='paid'){const payer=paying.type==='fee'?'':v('payer');if(paying.type!=='fee'&&payer.split(/\s+/).length<2)return fail(L('Введіть ПІБ платника.','Enter the payer’s full name.'));if((db.pays||[]).some(p=>p.type===paying.type&&p.id===paying.id))return fail(L('Ця оплата вже перевіряється.','This payment is already being checked.'));paying.payer=payer;const y0=db.orders.find(x=>x.id===paying.id),sum=paying.type==='fee'?fee(y0.price):PRICE[paying.type];tg(paying.type,sum);(db.pays=db.pays||[]).push(paying);const y=db.orders.find(x=>x.id===paying.id);if(paying.type==='fee'&&y)y.st='check';paying=null;say(L('Заявку створено. Чекайте на перевірку.','Request created. Waiting for review.'))}
 if(a==='approve'&&isAdmin){const p=db.pays.splice(+id,1)[0];if(p)apply(p)}
 if(a==='testpay'&&TEST){apply(paying);paying=null;say(L('Тест: гроші не списано.','Test: no money charged.'))}
 if(a==='confirm'){const p=paying,w=window.open('','_blank');
  try{const j=await(await fetch(API_URL+'/pay',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:p.type,id:p.id})})).json();
   w.location=j.url;(db.pays=db.pays||[]).push({...p,pid:j.id});const y=db.orders.find(x=>x.id===p.id);if(p.type==='fee'&&y)y.st='check';paying=null;checkPays()}
  catch(e){w&&w.close();return fail(L('Сервер оплати недоступний.','Payment server unavailable.'))}}
 if(a==='refund')o.refund='done';
 if(a==='expire')o.st='dead';
 if(a==='sent'){const t=v('t'+id).replace(/\s/g,'');
  if(!/^\d{14}$/.test(t))return fail(L('Введіть 14 цифр ТТН.','Enter the 14-digit waybill.'));
  if(db.orders.some(x=>x!==o&&x.ttn===t))return fail(L('Ця ТТН вже використана.','This waybill is already used.'));
  try{const d=await npStatus(t,o.tel||'');
   if(['2','3'].includes(String(d.StatusCode)))return fail(L('ТТН не знайдено.','Waybill not found.'));
   if(d.CityRecipient&&!o.city.toLowerCase().includes(d.CityRecipient.toLowerCase()))return fail(L('ТТН веде в інше місто.','Waybill goes to another city.'));
   o.statusText=d.Status+(d.CityRecipient?'':L(' (місто не перевірено)',' (city not verified)'));o.test=false}
  catch(e){if(!TEST)return fail(L('Нова пошта недоступна. Спробуйте пізніше.','Nova Poshta unavailable. Try later.'));o.test=true;o.statusText=L('Тест: ТТН не перевірена.','Test: waybill not verified.')}
  o.ttn=t;o.st='sent'}
 if(a==='mod')g.hidden=!g.hidden;
 if(a==='chat'){const [gid,as]=id.split(':');chat={good:+gid,as};buying=paying=null;scrollTo(0,0)}
 if(a==='ph'){const [i,k]=id.split(':');if(k==='left'){if(+i)draft.img.splice(i-1,0,...draft.img.splice(+i,1))}else draft[k].splice(+i,1);$('photos').innerHTML=photos();return}
 if(a==='quick'){$('text').value=b.textContent;document.querySelector('[data-a=send]').click();return}
 if(a==='copy'){try{await navigator.clipboard.writeText(CARD.replace(/\s/g,''));say(L('Номер картки скопійовано ✅','Card number copied ✅'))}catch(e){const r=document.createRange();r.selectNodeContents(b);getSelection().removeAllRanges();getSelection().addRange(r);say(L('Номер виділено, натисніть Ctrl+C.','Selected, press Ctrl+C.'))}return}
 if(a==='send'){const t=v('text'),x=db.goods.find(x=>x.id===chat.good);if(!t)return;
  if(isPrivate(t))return fail(L('Заборонено надсилати телефони, ПІБ, адреси, реквізити та посилання. Для доставки є форма замовлення.','Phones, names, addresses, payment details and links are not allowed. Use the order form.'));
  const m=db.chats[chat.good]=db.chats[chat.good]||[];m.push({who:chat.as,text:t});
  if(chat.as==='buyer'&&x.bot){let r=botAnswer(x,t);
   if(BOT_URL)try{r=(await(await fetch(BOT_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:t,item:{name:x.name,desc:x.desc,price:x.price,sizes:x.sizes,label:x.onlabel}})})).json()).answer||r;if(isPrivate(r))r=L('Цю інформацію я не надаю.','I can’t share that.')}catch(e){}
   m.push({who:'bot',text:r})}}
 if(a==='review'){if(!v('r'+id))return fail(L('Напишіть відгук.','Write a review.'));o.review=v('r'+id);o.stars=+v('s'+id)}
 render();save();
});
$('view').innerHTML='<div class="load"></div>';
load().then(()=>{render();track();if(API_URL)checkPays()});
setInterval(()=>{
 document.querySelectorAll('[data-until]').forEach(e=>e.textContent=timeLeft(+e.dataset.until));
 db.goods.filter(g=>g.shop===db.shop&&g.until<Date.now()&&!g.warned).forEach(g=>{g.warned=true;say(L('Топ закінчився: ','Top ended: ')+g.name);save()});
 if(API_URL)checkPays();
},3e4);
setInterval(()=>{if(db.orders.some(o=>o.st==='sent')&&!document.activeElement.matches('input,textarea'))track()},6e5);
// Вхід в адмінку: 5 разів натиснути на назву Tintl
document.querySelector('h1').addEventListener('click',()=>{if(++taps<5)return;taps=0;ask=true;chat=buying=paying=null;render()});
// Перегляд фото на весь екран
const box=document.createElement('div');box.id='box';box.hidden=true;
box.innerHTML='<img alt=""><div><button data-b="-1">←</button><span></span><button data-b="1">→</button><button data-b="0">✕</button></div>';
document.body.append(box);
let pics=[],at=0,x0=0;
const show=n=>{at=(n+pics.length)%pics.length;const i=box.querySelector('img');i.src=pics[at];i.style.animation='none';void i.offsetWidth;i.style.animation='';box.querySelector('span').textContent=(at+1)+' / '+pics.length;box.hidden=false};
document.addEventListener('click',e=>{const i=e.target.closest('.card>img,.card>.strip img');if(!i)return;pics=[...i.closest('.card').querySelectorAll(':scope>img,:scope>.strip img')].map(x=>x.src);show(pics.indexOf(i.src))});
box.addEventListener('click',e=>{const d=e.target.dataset.b;if(d==='0'||e.target===box)box.hidden=true;else if(d)show(at+ +d)});
box.addEventListener('touchstart',e=>x0=e.touches[0].clientX,{passive:true});
box.addEventListener('touchend',e=>{const d=e.changedTouches[0].clientX-x0;if(Math.abs(d)>50)show(at+(d<0?1:-1))});
document.addEventListener('keydown',e=>{if(box.hidden)return;if(e.key==='Escape')box.hidden=true;if(e.key==='ArrowLeft')show(at-1);if(e.key==='ArrowRight')show(at+1)});
