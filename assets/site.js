(()=>{'use strict';
const toggle=document.querySelector('.menu-toggle');
const nav=document.querySelector('.nav');
if(toggle&&nav){
 const closeMenu=()=>{nav.classList.remove('open');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','باز کردن منو');};
 toggle.addEventListener('click',()=>{
  const open=nav.classList.toggle('open');
  toggle.setAttribute('aria-expanded',String(open));
  toggle.setAttribute('aria-label',open?'بستن منو':'باز کردن منو');
 });
 nav.querySelectorAll('a').forEach(link=>link.addEventListener('click',closeMenu));
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&nav.classList.contains('open')){closeMenu();toggle.focus();}});
 document.addEventListener('click',event=>{if(nav.classList.contains('open')&&!nav.contains(event.target)&&!toggle.contains(event.target))closeMenu();});
}
const requestForm=document.getElementById('consultation-request');
if(requestForm){
 requestForm.addEventListener('submit',event=>{
  event.preventDefault();
  if(!requestForm.reportValidity())return;
  const data=new FormData(requestForm);
  const subject=encodeURIComponent('درخواست هماهنگی مشاوره حقوقی');
  const body=encodeURIComponent('نام: '+data.get('name')+'\nشماره تماس: '+data.get('phone')+'\nدفتر موردنظر: '+data.get('office')+'\nشرح کوتاه موضوع:\n'+data.get('summary')+'\n\nاین پیام از طریق فرم وب‌سایت آماده شده است.');
  window.location.href='mailto:Faranakkaramigilan@gmail.com?subject='+subject+'&body='+body;
 });
}
const year=document.getElementById('year');
if(year)year.textContent=new Date().getFullYear();
const revealItems=document.querySelectorAll('.reveal');
if('IntersectionObserver'in window&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
 const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
  if(entry.isIntersecting){entry.target.classList.add('is-visible');observer.unobserve(entry.target);}
 }),{threshold:.12});
 revealItems.forEach(item=>observer.observe(item));
}else{revealItems.forEach(item=>item.classList.add('is-visible'));}
})();