(()=>{'use strict';
const toggle=document.querySelector('.menu-toggle');
const nav=toggle
 ? (document.getElementById(toggle.getAttribute('aria-controls'))||document.querySelector('.jx-nav,.nav'))
 : null;
if(toggle&&nav){
 toggle.type='button';
 const menuText=document.documentElement.lang==='en'?{open:'Open menu',close:'Close menu'}:{open:'باز کردن منو',close:'بستن منو'};
 const closeMenu=()=>{
  nav.classList.remove('open');
  nav.setAttribute('aria-hidden','true');
  toggle.setAttribute('aria-expanded','false');
  toggle.setAttribute('aria-label',menuText.open);
 };
 toggle.addEventListener('click',event=>{
  event.preventDefault();
  const open=!nav.classList.contains('open');
  nav.classList.toggle('open',open);
  nav.setAttribute('aria-hidden',String(!open));
  toggle.setAttribute('aria-expanded',String(open));
  toggle.setAttribute('aria-label',open?menuText.close:menuText.open);
 });
 nav.querySelectorAll('a').forEach(link=>link.addEventListener('click',closeMenu));
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&nav.classList.contains('open')){closeMenu();toggle.focus();}
 });
 document.addEventListener('click',event=>{
  if(nav.classList.contains('open')&&!nav.contains(event.target)&&!toggle.contains(event.target))closeMenu();
 });
}

// Keep exactly one unframed language switcher in the navigation on both languages.
const currentPath=window.location.pathname;
const isEnglish=currentPath==='/en'||currentPath.startsWith('/en/');
const persianPath=isEnglish?(currentPath.replace(/^\/en(?=\/|$)/,'')||'/'):currentPath;
const englishPath='/en'+(currentPath==='/'?'':currentPath);
const navTarget=document.querySelector('.jx-nav,.nav');
if(navTarget){
 const candidates=[...navTarget.querySelectorAll('a.language-switch,a.jx-language-switch,a[lang="en"],a[lang="fa"],a[aria-label*="language" i]')];
 const switcher=candidates.shift()||document.createElement('a');
 candidates.forEach(item=>item.remove());
 switcher.className='language-switch';
 switcher.href=isEnglish?persianPath:englishPath;
 switcher.textContent='EN | FA';
 switcher.removeAttribute('style');
 switcher.setAttribute('lang','en');
 switcher.setAttribute('aria-label','Switch language');
 if(!switcher.isConnected)navTarget.append(switcher);
}
const requestForm=document.getElementById('consultation-request');
if(requestForm){
 const status=document.getElementById('consultation-status');
 const submit=requestForm.querySelector('[type="submit"]');
 let startedAt=Date.now();
 requestForm.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!requestForm.reportValidity())return;
  const data=new FormData(requestForm);
  const payload={kind:'contact',name:data.get('name'),phone:data.get('phone'),office:data.get('office'),summary:data.get('summary'),website:data.get('website')||'',formStartedAt:startedAt};
  submit.disabled=true;
  if(status){status.textContent='در حال ارسال درخواست…';status.setAttribute('aria-busy','true');}
  try{
   const response=await fetch('https://mail.karamigilan.ir/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
   const result=await response.json().catch(()=>({}));
   if(!response.ok||!result.ok)throw new Error(result.message||'ارسال درخواست انجام نشد. لطفاً کمی بعد دوباره تلاش کنید.');
   if(status)status.textContent=result.message||'درخواست شما با موفقیت ارسال شد.';
   requestForm.reset();
   startedAt=Date.now();
  }catch(error){
   if(status)status.textContent=error.message||'ارتباط با سرویس ارسال برقرار نشد. لطفاً از طریق تلفن دفتر تماس بگیرید.';
  }finally{
   submit.disabled=false;
   if(status)status.removeAttribute('aria-busy');
  }
 });
}
const year=document.getElementById('year');
if(year)year.textContent=new Date().getFullYear();
const revealItems=document.querySelectorAll('.jx-reveal');
if('IntersectionObserver'in window&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
 const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
  if(entry.isIntersecting){entry.target.classList.add('is-visible');observer.unobserve(entry.target);}
 }),{threshold:.12});
 revealItems.forEach(item=>observer.observe(item));
}else{revealItems.forEach(item=>item.classList.add('is-visible'));}
})();