'use strict';

const $ = (selector, parent = document) => parent.querySelector(selector);
const all = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const showcase = $('.showcase');
const pinned = $('.pinned');
const projects = all('.project');
const choices = all('.choices button');
const pause = $('.pause');
const dialog = $('dialog');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const nav = $('nav');
const menu = $('.menu');
const navigation = all('nav a');
const header = $('.mast');
const ids = projects.map((project) => project.dataset.id);
let current = -1;
let visible = false;
let paused = false;
let travel = 0;
let pin = 0;

function toggleMenu(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', open);
  $('use', menu).setAttribute('href', open ? '#x' : '#menu');
}
menu.onclick = () => toggleMenu(!nav.classList.contains('open'));
document.addEventListener('click', (event) => {
  if (!menu.contains(event.target)) toggleMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    toggleMenu(false);
    menu.focus();
  }
});

function updatePreview() {
  const preview = $('video', projects[current]);
  pause.hidden = !preview;
  all('.stage video').forEach((video) => {
    if (video !== preview || paused || !visible || document.hidden || dialog.open) {
      video.pause();
      return;
    }
    if (!video.hasAttribute('src')) video.src = video.dataset.src;
    video.muted = true;
    if (video.paused)
      video.play().catch(() => {
        if (video === $('.active video')) updatePause();
      });
  });
  updatePause();
}
function updatePause() {
  const playing = $('.active video')?.paused === false;
  $('use', pause).setAttribute('href', playing ? '#pause' : '#play');
  pause.setAttribute('aria-label', playing ? 'Pause preview' : 'Play preview');
}
pause.onclick = () => {
  paused = !$('.active video').paused;
  updatePreview();
};
all('.stage video').forEach((video) => {
  video.onplay = video.onpause = updatePause;
});
function selectProject(index) {
  if (index === current) return;
  if ($('.project.active')?.contains(document.activeElement)) {
    choices[index].focus({ preventScroll: true });
  }
  current = index;
  projects.forEach((project, i) => {
    project.classList.toggle('active', i === current);
    project.inert = i !== current;
    choices[i].setAttribute('aria-pressed', i === current);
  });
  $('.count span').textContent = String(current + 1).padStart(2, '0');
  updatePreview();
}

// Keep normal page scrolling and links intact. Only pin when the entire
// card and all controls fit between the navigation and viewport bottom.
function measure() {
  const space = document.documentElement.clientHeight - header.offsetHeight - pinned.offsetHeight;
  pin = Math.round(header.offsetHeight + Math.max(12, space * 0.36));
  travel = !reduceMotion.matches && space > 32 ? Math.round(innerHeight * 1.34) : 0;
  showcase.style.setProperty('--pin', pin + 'px');
  showcase.style.setProperty('--travel', travel + 'px');
  showcase.classList.toggle('scrolling', travel > 0);
  if (reduceMotion.matches || navigator.connection?.saveData) paused = true;
  syncScroll();
  updatePreview();
}
function syncScroll() {
  if (travel && !dialog.open) {
    const fraction = (pin - showcase.getBoundingClientRect().top) / travel;
    selectProject(Math.min(projects.length - 1, Math.max(0, Math.floor(fraction * projects.length))));
  }
  const mark = header.offsetHeight + Math.min(220, innerHeight / 3);
  const active =
    $('#about').getBoundingClientRect().top <= mark
      ? 2
      : $('#career').getBoundingClientRect().top <= mark
        ? 1
        : 0;
  navigation.forEach((link, i) => {
    if (i === active && !link.hasAttribute('aria-current')) link.setAttribute('aria-current', 'location');
    if (i !== active && link.hasAttribute('aria-current')) link.removeAttribute('aria-current');
  });
}
function goToProject(index) {
  const next = (index + projects.length) % projects.length;
  if (current === next) return;
  if (travel) {
    const fraction = (next + 0.5) / projects.length;
    window.scrollBy({
      top: showcase.getBoundingClientRect().top - pin + travel * fraction,
      behavior: 'instant',
    });
  }
  selectProject(next);
}
choices.forEach((button, i) => (button.onclick = () => goToProject(i)));
$('.rail .next').onclick = () => goToProject(current + 1);
$('.rail .prev').onclick = () => goToProject(current - 1);
function horizontalNavigation(element, shift) {
  let start;
  element.addEventListener('keydown', (event) => {
    if (event.target.matches('video') || event.altKey || event.metaKey || event.ctrlKey) return;
    if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      shift(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  element.addEventListener(
    'touchstart',
    (event) => {
      start =
        event.touches.length === 1 && !event.target.matches('video[controls]') ? event.touches[0] : null;
    },
    { passive: true },
  );
  element.addEventListener(
    'touchend',
    (event) => {
      if (!start) return;
      const dx = event.changedTouches[0].clientX - start.clientX;
      const dy = event.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.65) shift(dx < 0 ? 1 : -1);
    },
    { passive: true },
  );
}
horizontalNavigation(showcase, (direction) => {
  const choosing = choices.includes(document.activeElement);
  goToProject(current + direction);
  if (choosing) choices[current].focus({ preventScroll: true });
});
showcase.classList.add('ready');
selectProject(0);
measure();
new ResizeObserver(measure).observe(pinned);
new IntersectionObserver(
  (entries) => {
    visible = entries[0].isIntersecting;
    updatePreview();
  },
  { threshold: 0.05 },
).observe($('.stage'));
document.addEventListener('visibilitychange', updatePreview);
reduceMotion.addEventListener('change', measure);
window.addEventListener('resize', measure);
window.addEventListener('scroll', syncScroll, { passive: true });

// A project link is shareable. Back closes the viewer at the same scroll position.
const body = $('.viewer-body');
const steps = $('.steps');
let pages = [];
let step = 0;
function showStep(index, play = false) {
  step = (index + pages.length) % pages.length;
  $('video', body)?.pause();
  body.replaceChildren(pages[step].cloneNode(true));
  $('.viewer-scroll').scrollTop = 0;
  all('button', steps).forEach((button, i) => button.setAttribute('aria-pressed', i === step));
  const video = $('video', body);
  if (play && video) video.play().catch(() => {});
}
function openProject(id, mode) {
  const index = ids.indexOf(id);
  if (index < 0) return;
  pages = [...document.getElementById(id).content.children];
  dialog.dataset.project = id;
  $('#viewer-title').textContent = $('h2', projects[index]).textContent;
  steps.replaceChildren();
  pages.forEach((page, i) => {
    const button = document.createElement('button');
    button.textContent = page.matches('article') ? 'Case study' : '0' + (i + 1);
    button.setAttribute('aria-label', button.textContent + ' · ' + $('h3', page).textContent);
    button.onclick = () => showStep(i, true);
    steps.append(button);
  });
  if (!dialog.open) dialog.showModal();
  updatePreview();
  showStep(mode === 'demo' ? 0 : pages.length - 1, mode === 'demo');
}
document.addEventListener('click', (event) => {
  const trigger = event.target.closest('[data-mode],a[href^="#"]');
  if (!trigger || event.metaKey || event.ctrlKey || event.shiftKey) return;
  const id = trigger.closest('.project')?.dataset.id || trigger.hash?.slice(1);
  if (ids.includes(id)) {
    event.preventDefault();
    history.pushState({ viewer: true }, '', '#' + id);
    openProject(id, trigger.dataset.mode);
  } else if (id && document.getElementById(id)?.matches('details')) {
    document.getElementById(id).open = true;
  }
});
function closeViewer() {
  dialog.close();
  if (history.state?.viewer) history.back();
  else history.replaceState(null, '', location.pathname + location.search);
}
$('.close').onclick = closeViewer;
dialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeViewer();
});
dialog.addEventListener('click', (event) => {
  if (event.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)
    closeViewer();
});
dialog.addEventListener('close', () => {
  $('video', body)?.pause();
  body.replaceChildren();
  updatePreview();
});
$('.viewer-footer .prev').onclick = () => showStep(step - 1);
$('.viewer-footer .next').onclick = () => showStep(step + 1);
horizontalNavigation(dialog, (direction) => showStep(step + direction));
function followHash() {
  const id = location.hash.slice(1);
  const legacy = { achievements: 'career', ambitions: 'contact' };
  if (Object.hasOwn(legacy, id)) document.getElementById(legacy[id]).scrollIntoView();
  if (ids.includes(id)) openProject(id, 'story');
  else {
    if (dialog.open) dialog.close();
    const target = document.getElementById(id);
    if (target?.matches('details')) target.open = true;
  }
}
window.addEventListener('hashchange', followHash);
followHash();

const copyEmail = $('.copy-email');
copyEmail.onclick = async () => {
  const link = $('.reach a');
  try {
    await navigator.clipboard.writeText(link.href.slice(7));
    copyEmail.textContent = 'Copied';
  } catch {
    window.getSelection().selectAllChildren(link);
    copyEmail.textContent = 'Email selected';
  }
  setTimeout(() => {
    copyEmail.textContent = 'Copy email';
  }, 2300);
};
