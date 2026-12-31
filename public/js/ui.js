
(()=>{const gate=$('gate'),card=gate.querySelector('.card'),shade=$('entryShade');let member=false;card.hidden=true;for(let i=18;i<=100;i++)$('guestAge').append(new Option(i,i));function open(m){member=m;card.hidden=false;shade.hidden=true;$('guestEntry').setAttribute('aria-pressed',String(!m));$('memberEntry').setAttribute('aria-pressed',String(m));card.querySelector('h2').textContent=m?'دخول الأعضاء':'دخول كضيف';$('guestDetails').hidden=m;$('password').hidden=!m;card.querySelector('.authActions').hidden=!m;$('enter').hidden=m;$('error').textContent='';$('nick').focus()}function close(){shade.hidden=true}$('closeEntry').onclick=shade.onclick=close;$('memberEntry').onclick=()=>open(true);$('guestEntry').onclick=()=>open(false);$('landingMenu').onclick=()=>open(false);open(false);const consent=()=>{if($('entryConsent').checked)return true;$('error').textContent='وافق على شروط الاستخدام وسياسة الخصوصية أولاً';return false};for(const id of ['loginMember','registerMember']){const action=$(id).onclick;$(id).onclick=e=>{if(consent())action(e)}}const previousEnter=enter;enter=function(){if(!joined&&!localStorage.getItem('loungeToken')&&!localStorage.getItem('guestProfile')&&!consent())return;if(!joined&&!localStorage.getItem('loungeToken')){if(!card.hidden){if(!$('guestAge').value&&!localStorage.getItem('guestProfile')){$('error').textContent='حدد العمر';return}if($('remember').checked&&$('guestAge').value)localStorage.setItem('guestProfile',JSON.stringify({age:$('guestAge').value,gender:$('guestGender').value}));else if(!$('remember').checked)localStorage.removeItem('guestProfile')}else if(!localStorage.getItem('guestProfile')){open(false);return}}previousEnter()};$('enter').onclick=enter;$('nick').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(member)$('loginMember').click();else enter()}};$('termsLink').onclick=()=>alert('احترم الآخرين. يمنع التحرش والتهديد والإساءة والرسائل المزعجة.');$('privacyLink').onclick=()=>alert('يُحفظ الاسم وبيانات الدخول المختارة على جهازك عند تفعيل التذكر. قد تُخزن رسائل الدردشة على الخادم. لا تشارك بياناتك الخاصة.');$('msg').placeholder='اكتب رسالة...';const header=document.querySelector('header');$('themeOpen').textContent='الثيم';$('themeOpen').onclick=showThemes;for(const b of header.querySelectorAll('button'))if(b.title==='تخفيف الحركة')b.hidden=true;const tools=btn('＋',()=>{const p=$('settingsCard'),g=el('div',null,'toolsGrid');for(const b of $('royalTools').children)g.append(btn(b.textContent,()=>b.click()));p.replaceChildren(el('h2','الأدوات'),g,btn('إغلاق',closePanel));$('settings').classList.remove('hidden')});tools.type='button';tools.title='الأدوات';$('form').prepend(tools);for(const b of $('form').querySelectorAll('button'))if(b.title==='استوديو المؤثرات')b.hidden=true;let notices=[],prior=new Map(),initial=true;const original=render;render=function(){original();const box=$('messages');box.querySelectorAll('.systemRow,.joinRow').forEach(n=>n.remove());if(!peer){const sys=el('div','مرحباً بك في # '+room+' • احترم الآخرين','systemRow');box.prepend(sys);for(const n of notices.filter(n=>n.room===room).slice(-8))box.append(el('div',n.name+' '+n.action,'joinRow'))}for(const b of box.querySelectorAll('.bubble')){const name=b.querySelector('b span:last-child');const u=users.find(u=>u.name===name?.textContent);if(u?.is_vip&&!name.querySelector('.vip'))name.append(el('span',' VIP','vip'))}};s.on('disconnect',()=>{initial=true;prior.clear()});s.on('roster',items=>{const next=new Map(items.map(u=>[u.id,u]));if(!initial){for(const [id,u] of next)if(id!==s.id&&prior.get(id)?.room!==u.room)notices.push({name:u.name,room:u.room,action:'انضم'});for(const [id,u] of prior)if(id!==s.id&&next.get(id)?.room!==u.room)notices.push({name:u.name,room:u.room,action:'غادر'})}initial=false;prior=next;notices=notices.slice(-50);$('status').textContent=String(items.length);if(joined)render()});const oldView=view;view=function(v){oldView(document.body.dataset.view===v&&v!=='chat'?'chat':v)};document.querySelector('section').addEventListener('pointerdown',()=>{if(document.body.dataset.view!=='chat')oldView('chat')});$('settings').addEventListener('click',e=>{if(e.target===$('settings'))closePanel()});document.addEventListener('keydown',e=>{if(e.key==='Escape'){close();closePanel();oldView('chat')}});render();})();

;(()=>{const available=id=>s.connected&&users.some(u=>u.id===id);const accepted=new Set(),unread=new Map();const bar=el('div',null,'privateActions');$('form').before(bar);const inbox=btn('✉ الخاص',showInbox);document.querySelector('header').append(inbox);const info=el('span');const attach=btn('📎 وسائط',()=>pick());const record=btn('🎙 تسجيل',()=>voice());bar.append(info,attach,record);function refresh(){bar.hidden=!peer;const ok=!!peer&&available(peer.id);attach.disabled=record.disabled=!ok;info.textContent=ok?'الخاص متاح':'الخاص غير متاح';inbox.textContent='✉ الخاص '+([...unread.values()].reduce((a,b)=>a+b,0)||'');}function showInbox(){const p=$('settingsCard');p.replaceChildren(el('h2','رسائل الخاص'));for(const u of users.filter(u=>accepted.has(u.id)||unread.has(u.id)))p.append(btn(u.name+' ('+(unread.get(u.id)||0)+')',()=>{selectPeer(u);closePanel()}));p.append(btn('إغلاق',closePanel));$('settings').classList.remove('hidden')}const old=selectPeer;selectPeer=function(u){old(u);unread.delete(u.id);accepted.add(u.id);refresh()};const oldRoom=selectRoom;selectRoom=function(r){oldRoom(r);refresh()};s.on('message',m=>{if(m.private)accepted.add(m.from===s.id?m.to:m.from);if(m.private&&m.from!==s.id&&peer?.id!==m.from){unread.set(m.from,(unread.get(m.from)||0)+1);refresh()}});s.on('disconnect',()=>{accepted.clear();unread.clear();refresh()});s.on('roster',items=>{const ids=new Set(items.map(x=>x.id));for(const map of [unread])for(const id of map.keys())if(!ids.has(id))map.delete(id);for(const id of accepted)if(!ids.has(id))accepted.delete(id);refresh()});const submit=$('form').onsubmit;$('form').onsubmit=e=>{if(peer&&!available(peer.id)){e.preventDefault();info.textContent='الخاص غير متاح لهذا المستخدم';return}submit(e)};function send(file,id){if(!available(id)||!file||file.size>1000000){alert('الحد الأقصى للملف 1 ميغابايت، ويجب أن يكون الخاص متاحاً');return}if(!/^(image\/(png|jpeg|webp|gif)|audio\/(mpeg|ogg|webm|wav|mp4)|video\/(mp4|webm))$/.test(file.type.split(';')[0])){alert('صيغة غير مدعومة');return}const reader=new FileReader();reader.onload=()=>{if(available(id))s.emit('message',{to:id,text:'[media]'+String(reader.result).replace(/;codecs=[^;]+;/,';')})};reader.readAsDataURL(file)}function pick(){const id=peer?.id,i=el('input');i.type='file';i.accept='image/png,image/jpeg,image/webp,image/gif,audio/*,video/mp4,video/webm';i.onchange=()=>send(i.files[0],id);i.click()}let rec;async function voice(){if(rec?.state==='recording'){rec.stop();return}const id=peer?.id;try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});try{const mimeType=['audio/mp4','audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t));rec=new MediaRecorder(stream,{...(mimeType?{mimeType}:{}),audioBitsPerSecond:32000});const chunks=[];rec.ondataavailable=e=>chunks.push(e.data);rec.onstop=()=>{stream.getTracks().forEach(t=>t.stop());record.textContent='🎙 تسجيل';const blob=new Blob(chunks,{type:(rec.mimeType||chunks[0]?.type||'audio/webm').split(';')[0]});if(blob.size)send(blob,id);else alert('التسجيل فارغ، حاول مجدداً')};const current=rec;rec.start();record.textContent='■ إيقاف';setTimeout(()=>{if(current.state==='recording')current.stop()},30000)}catch(e){stream.getTracks().forEach(t=>t.stop());throw e}}catch{alert('تعذر التسجيل، تحقق من إذن الميكروفون')}}refresh()})();

;(()=>{let call=null;
const bar=document.querySelector('.privateActions');
const panel=el('div',null,'callOverlay');
panel.hidden=true;
const label=el('h2','');
const remote=el('video'),local=el('video');
const videoStage=el('div',null,'callVideoStage');
const actions=el('div',null,'callControls');
const hint=el('p','استخدم اتصالاً آمناً واسمح للمتصفح بالوصول إلى الميكروفون أو الكاميرا عند الطلب.','callHint');
for(const v of [remote,local]){v.autoplay=true;v.playsInline=true;v.setAttribute('playsinline','');}
remote.className='callRemoteVideo';local.className='callLocalVideo';local.muted=true;
videoStage.append(remote,local);panel.append(label,hint,videoStage,actions);document.body.append(panel);
function iconButton(symbol,title,handler,kind=''){const b=btn('',handler);b.className='callIconButton '+kind;b.title=title;b.setAttribute('aria-label',title);b.innerHTML=symbol;b.type='button';return b}
const svg=(d)=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>';
function show(t){label.textContent=t;panel.hidden=false;panel.classList.add('visible')}
function hide(){panel.hidden=true;panel.classList.remove('visible')}
function signal(x,data){if(call!==x)return;if(!x.id||!x.accepted){x.pendingSignals.push(data);return}s.emit('call:signal',{id:x.id,data})}
function flushSignals(x){if(call!==x||!x.id||!x.accepted)return;for(const data of x.pendingSignals.splice(0))s.emit('call:signal',{id:x.id,data})}
function stop(notify=true){const x=call;call=null;if(x){if(notify&&x.id)s.emit('call:end',{id:x.id});clearInterval(x.clock);clearTimeout(x.connectTimer);x.pc?.close();x.stream?.getTracks().forEach(t=>t.stop())}remote.srcObject=local.srcObject=null;hide();actions.replaceChildren();videoStage.classList.remove('audioOnly')}
function armConnection(x){clearTimeout(x.connectTimer);x.connectTimer=setTimeout(()=>{if(call===x&&x.pc?.connectionState!=='connected')fail('انتهت مهلة الاتصال. تحقق من الشبكة وأعد المحاولة.')},30000)}
function fail(message='تعذر إكمال الاتصال. تحقق من أذونات الميكروفون والكاميرا والشبكة.'){stop();alert(message)}
function controls(x){
 actions.replaceChildren();
 actions.append(iconButton(svg('M6 6l12 12M6 18 18 6'),'إنهاء المكالمة',()=>stop(),'callEnd'));
 actions.append(iconButton(svg('M12 2v10m-7-5a7 7 0 1 0 14 0'),'كتم / تشغيل الميكروفون',e=>{const tracks=x.stream?.getAudioTracks()||[];tracks.forEach(t=>t.enabled=!t.enabled);e.currentTarget.classList.toggle('muted',tracks.length>0&&!tracks[0].enabled)},''));
 if(x.mode==='video'){
  actions.append(iconButton(svg('M3 7h12v10H3zM15 10l6-3v10l-6-3z'),'إغلاق / تشغيل الكاميرا',e=>{const tracks=x.stream?.getVideoTracks()||[];tracks.forEach(t=>t.enabled=!t.enabled);e.currentTarget.classList.toggle('muted',tracks.length>0&&!tracks[0].enabled)}));
  actions.append(iconButton(svg('M4 7h16M7 4 4 7l3 3M20 17H4m13-3 3 3-3 3'),'تبديل الكاميرا',async()=>{if(x.switching||call!==x)return;x.switching=true;let next;try{const old=x.stream.getVideoTracks()[0];if(!old)throw Error('no camera');const facing=x.facing==='environment'?'user':'environment';next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing}},audio:false});if(call!==x)return;const track=next.getVideoTracks()[0],sender=x.pc.getSenders().find(t=>t.track===old);if(!sender)throw Error('sender missing');await sender.replaceTrack(track);if(call!==x)return;x.stream.removeTrack(old);old.stop();x.stream.addTrack(track);local.srcObject=x.stream;x.facing=facing;next=null}catch{if(call===x)alert('تعذر تبديل الكاميرا على هذا الجهاز')}finally{next?.getTracks().forEach(t=>t.stop());x.switching=false}}));
 }
}
async function prepare(x){
 if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)throw Error('المتصفح لا يدعم المكالمات');
 const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:x.mode==='video'?{facingMode:{ideal:'user'}}:false});
 if(call!==x){stream.getTracks().forEach(t=>t.stop());throw Error('cancelled')}
 x.stream=stream;local.srcObject=stream;local.hidden=x.mode!=='video';remote.hidden=false;videoStage.classList.toggle('audioOnly',x.mode==='audio');
 const config=await new Promise(resolve=>s.timeout(7000).emit('call:ice',(err,r)=>resolve(!err&&r?.ok&&Array.isArray(r.iceServers)&&r.iceServers.length?r.iceServers:[{urls:'stun:stun.l.google.com:19302'}])));
 if(call!==x)throw Error('cancelled');
 const pc=x.pc=new RTCPeerConnection({iceServers:config});
 stream.getTracks().forEach(t=>pc.addTrack(t,stream));
 pc.onicecandidate=e=>{if(e.candidate)signal(x,{candidate:e.candidate.toJSON()})};
 pc.ontrack=e=>{const incoming=e.streams?.[0];if(incoming){remote.srcObject=incoming;remote.play().catch(()=>{})}};
 pc.onconnectionstatechange=()=>{if(call!==x)return;if(pc.connectionState==='connected'){clearTimeout(x.connectTimer);if(!x.clock){const started=Date.now();label.textContent='تم الاتصال • 00:00';x.clock=setInterval(()=>{if(call!==x)return;const n=Math.floor((Date.now()-started)/1000);label.textContent='تم الاتصال • '+Math.floor(n/60)+':'+String(n%60).padStart(2,'0')},1000)}}else if(['failed','closed'].includes(pc.connectionState)&&pc.connectionState==='failed')fail('تعذر إنشاء مسار الاتصال. قد تحتاج الشبكة إلى خادم TURN.')}
 ;
 controls(x)
}
async function start(mode){
 if(call||!peer||!s.connected)return;
 const x=call={mode,queue:[],pendingSignals:[],accepted:false,target:peer.id};
 show(mode==='video'?'جارٍ بدء مكالمة الفيديو…':'جارٍ بدء المكالمة الصوتية…');
 actions.replaceChildren(iconButton(svg('M6 6l12 12M6 18 18 6'),'إلغاء الاتصال',()=>stop(),'callEnd'));
 try{
  await prepare(x);
  s.timeout(12000).emit('call:start',{to:x.target,mode},(err,r)=>{
   if(call!==x){if(r?.id)s.emit('call:end',{id:r.id});return}
   if(err||!r?.ok){stop();alert('لم يتم إرسال طلب الاتصال. قد يكون العضو غير متصل أو مشغولاً.');return}
   x.id=r.id;show('يرنّ لدى الطرف الآخر…');
  });
 }catch(e){if(call===x)fail(e?.name==='NotAllowedError'?'لم تسمح للمتصفح باستخدام الميكروفون أو الكاميرا. فعّل الإذن ثم حاول مجدداً.':e?.name==='NotFoundError'?'لم يتم العثور على ميكروفون أو كاميرا متاحة.':'تعذر تجهيز المكالمة. تحقق من أذونات الجهاز.')}
}
bar.append(iconButton(svg('M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.7L7.2 10a16 16 0 0 0 6 6l1.8-1.8a2 2 0 0 1 1.7-.6l2.8.5a2 2 0 0 1 1.7 2z'),'مكالمة صوتية',()=>start('audio'),'callStart'),iconButton(svg('M3 5h12v14H3zM15 10l6-4v12l-6-4z'),'مكالمة فيديو',()=>start('video'),'callStart'));
s.on('call:incoming',m=>{
 if(call){s.emit('call:end',{id:m.id});return}
 const x=call={...m,queue:[],pendingSignals:[],accepted:false};
 show((m.name||'عضو')+' • '+(m.mode==='video'?'مكالمة فيديو واردة':'مكالمة صوتية واردة'));
 actions.replaceChildren(
  iconButton(svg('M5 12a7 7 0 0 1 14 0v5h-4v-5h4M5 12v5h4v-5H5'),'قبول المكالمة',async()=>{actions.replaceChildren();try{await prepare(x);if(call===x){x.accepted=true;armConnection(x);s.emit('call:accept',{id:x.id});flushSignals(x);show('جارٍ توصيل المكالمة…')}}catch(e){if(call===x)fail(e?.name==='NotAllowedError'?'اسمح باستخدام الميكروفون والكاميرا لقبول المكالمة.':'تعذر تجهيز المكالمة على هذا الجهاز.')}},'callAccept'),
  iconButton(svg('M6 6l12 12M6 18 18 6'),'رفض المكالمة',()=>stop(),'callEnd')
 );
});
s.on('call:accepted',async m=>{
 const x=call;if(!x||x.id!==m.id)return;
 x.accepted=true;armConnection(x);flushSignals(x);
 try{const offer=await x.pc.createOffer();await x.pc.setLocalDescription(offer);signal(x,{description:x.pc.localDescription});show('جارٍ إنشاء الاتصال…')}
 catch{if(call===x)fail()}
});
s.on('call:signal',m=>{
 const x=call;if(!x||x.id!==m.id||!x.pc)return;
 x.chain=(x.chain||Promise.resolve()).then(async()=>{
  if(call!==x)return;const d=m.data;
  if(d.description){await x.pc.setRemoteDescription(d.description);for(const candidate of x.queue.splice(0))await x.pc.addIceCandidate(candidate);if(d.description.type==='offer'){await x.pc.setLocalDescription(await x.pc.createAnswer());signal(x,{description:x.pc.localDescription})}}
  else if(d.candidate){if(x.pc.remoteDescription)await x.pc.addIceCandidate(d.candidate);else x.queue.push(d.candidate)}
 }).catch(()=>{if(call===x)fail('وصلت إشارة اتصال غير مكتملة. أعد المحاولة أو استخدم شبكة أخرى.')});
});
s.on('call:end',m=>{if(call?.id===m.id)stop(false)});
s.on('disconnect',()=>stop(false));
})();

;(()=>{const heading=$('heading'),bar=document.querySelector('.privateActions'),buttons=[...bar.querySelectorAll('button')].slice(-2),back=btn('↩',()=>selectRoom(room)),tools=el('div',null,'dmHeaderTools');back.title='العودة للغرفة';tools.append(back,...buttons);heading.append(tools);buttons.forEach((b,i)=>{b.classList.add('callStart');b.title=i?'مكالمة فيديو':'مكالمة صوتية';b.setAttribute('aria-label',b.title)});function sync(){document.body.classList.toggle('dmMode',!!peer);tools.hidden=!peer;heading.querySelector('.avatar').textContent=peer?peer.name[0]:'#';if(peer)$('subtitle').textContent='محادثة خاصة • '+(users.some(u=>u.id===peer.id)?'متصل الآن':'غير متصل');buttons.forEach(b=>b.disabled=!peer||!s.connected||!users.some(u=>u.id===peer.id))}const p=selectPeer,q=selectRoom;selectPeer=function(u){p(u);sync()};selectRoom=function(r){q(r);sync()};s.on('roster',sync);s.on('disconnect',sync);s.on('connect',sync);sync()})();

;(()=>{const h=$('heading'),avatar=h.querySelector('.avatar'),tools=h.querySelector('.dmHeaderTools'),inbox=[...document.querySelectorAll('header button')].find(b=>b.textContent.includes('الخاص'));const members=btn('الأعضاء',()=>{const p=$('settingsCard');p.replaceChildren(el('h2','أعضاء # '+room));for(const u of users.filter(u=>u.room===room))p.append(btn(u.name,()=>showMember(u)));p.append(btn('إغلاق',closePanel));$('settings').classList.remove('hidden')});h.append(members);const menu=btn('⋮',()=>{if(peer)showMember(peer)});menu.setAttribute('aria-label','خيارات المحادثة والحظر والإبلاغ');tools.append(menu);const back=tools.querySelector('button');back.title='قائمة المحادثات';back.onclick=()=>inbox?.click();function sync(){members.hidden=!!peer;$('profileQuick').classList.add('hidden');$('roomCount').hidden=!!peer;avatar.textContent=peer?peer.name[0]:'#';if(peer){const u=users.find(u=>u.id===peer.id);$('subtitle').textContent=s.connected&&u?'● متصل الآن':'○ غير متصل';const photo=u?.avatar_url||peer.avatar_url;if(photo){try{const url=new URL(photo,location.origin);if(url.protocol==='https:'||url.origin===location.origin){const img=el('img');img.src=url.href;img.alt=peer.name;img.onerror=()=>{avatar.textContent=peer.name[0]};avatar.replaceChildren(img)}}catch{}}}else $('subtitle').textContent='غرفة عامة';}const p=selectPeer,q=selectRoom;selectPeer=function(u){p(u);sync()};selectRoom=function(r){q(r);sync()};s.on('roster',sync);s.on('disconnect',sync);sync()})();

;(()=>{const nav=$('nav'),roomList=$('roomList'),heading=$('heading');
const privateButton=[...document.querySelectorAll('header button')].find(b=>b.textContent.includes('الخاص'));
const back=btn('‹ الغرف',()=>view('rooms'));back.className='mobileRoomBack';heading.prepend(back);
const summary=el('div',null,'premiumSummary'),title=el('h2','اكتشف المجالس'),count=el('p');summary.append(title,count);$('rooms').prepend(summary);
function update(){count.textContent=rooms.length+' مجلس • '+users.length+' متصل';for(const b of roomList.querySelectorAll('button')){const name=b.children[1],number=b.querySelector('small');if(name&&number){name.classList.add('roomCardName');number.setAttribute('aria-label',number.textContent+' متصل')}}}
new MutationObserver(update).observe(roomList,{childList:true});update();
if(privateButton){const b=btn('',()=>privateButton.click());b.dataset.view='inbox';b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM3 6l9 7 9-7"/></svg>الخاص';nav.insertBefore(b,nav.querySelector('[data-view=profile]'));}
const oldView=view;view=function(v){oldView(v);for(const b of nav.querySelectorAll('button')){if(b.dataset.view===v)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}};view(document.body.dataset.view||'chat');
const player=el('audio');player.controls=true;player.preload='metadata';const dock=el('div',null,'premiumMusic');dock.hidden=true;const stop=btn('إغلاق',()=>{player.pause();dock.hidden=true});dock.append(player,stop);nav.before(dock);
let url;function chooseMusic(){const input=el('input');input.type='file';input.accept='audio/*';input.onchange=()=>{const file=input.files[0];if(!file)return;player.pause();if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(file);player.src=url;dock.hidden=false;player.play().catch(()=>{})};input.click()}
$('royalMusic').onclick=chooseMusic;
const oldPanel=panel;panel=function(type){oldPanel(type);if(type!=='profile')return;const p=$('settingsCard');const box=el('div',null,'premiumPrefs');box.append(el('h3','تخصيص القراءة'));const font=el('select');font.setAttribute('aria-label','نوع الخط');for(const f of ['Cairo','Tajawal','Amiri','Reem Kufi'])font.append(new Option(f,f));const size=el('input');size.type='range';size.min=14;size.max=22;size.setAttribute('aria-label','حجم الرسائل');font.value=localStorage.getItem('premiumFont')||'Cairo';size.value=localStorage.getItem('premiumSize')||'15';font.onchange=()=>{localStorage.setItem('premiumFont',font.value);prefs()};size.oninput=()=>{localStorage.setItem('premiumSize',size.value);prefs()};box.append(font,size,btn('مشغل الموسيقى',chooseMusic));p.prepend(box)};
function prefs(){const f=localStorage.getItem('premiumFont'),n=Number(localStorage.getItem('premiumSize')||15);document.body.style.setProperty('--premiumFont',['Cairo','Tajawal','Amiri','Reem Kufi'].includes(f)?f:'Cairo');document.body.style.setProperty('--chatSize',Math.max(14,Math.min(22,n||15))+'px')}prefs();
})();

;(()=>{const viewport=window.visualViewport;function resize(){if(viewport&&viewport.scale===1){document.body.style.setProperty('--visible-height',Math.round(viewport.height)+'px')}else document.body.style.removeProperty('--visible-height')}window.addEventListener('resize',resize,{passive:true});viewport?.addEventListener('resize',resize,{passive:true});resize();})();
