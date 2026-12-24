const $ = (s) => document.querySelector(s);

// menu on small screens
const menu = $('#menu');
$('.menu-btn').onclick = () => menu.showModal();
menu.onclick = (e) => { if (e.target.closest('a, button')) menu.close(); };

// the header turns solid once the page has moved
const bar = $('.bar'), float = () => bar.classList.toggle('float', scrollY > 40);
addEventListener('scroll', float, { passive: true });
float();

// phones move at different speeds while the first screen leaves
const wide = matchMedia('(min-width: 62rem)'), still = matchMedia('(prefers-reduced-motion: reduce)');
const phones = [...document.querySelectorAll('.trio .phone')];
const shift = () => { if (scrollY < innerHeight * 1.2) phones.forEach((p, i) => { p.style.translate = wide.matches && !still.matches ? `0 ${(-scrollY * [.05, .16, .1][i]).toFixed(1)}px` : ''; }); };
let waiting = false;
if (phones.length) addEventListener('scroll', () => { if (!waiting) { waiting = true; requestAnimationFrame(() => { waiting = false; shift(); }); } }, { passive: true });
