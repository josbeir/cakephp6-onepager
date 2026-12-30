import './walkthrough';
import './examples';

const menu = document.querySelector<HTMLButtonElement>('#menu')!;
const nav = document.querySelector<HTMLElement>('#nav')!;
function setMenu(open: boolean) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
}
menu.onclick = () => setMenu(!nav.classList.contains('open'));
document.addEventListener('click', event => {
  if (!menu.contains(event.target as Node)) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});

const boxes = Array.from(document.querySelectorAll<HTMLInputElement>('.checklist input'));
const key = 'cakephp-6:checklist';
function updateProgress() {
  const count = boxes.filter(box => box.checked).length;
  const reward = count === boxes.length ? ' · Nicely done. 🍰' : '';
  document.querySelector('#progress')!.textContent = `${count} / ${boxes.length}${reward}`;
}
try {
  const state: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
  if (Array.isArray(state)) boxes.forEach((box, i) => box.checked = state[i] === true);
} catch { /* Storage may be disabled. */ }
updateProgress();
boxes.forEach(box => box.onchange = () => {
  updateProgress();
  try { localStorage.setItem(key, JSON.stringify(boxes.map(input => input.checked))); }
  catch { /* Keep the checklist usable for this visit. */ }
});

let bites = 0;
document.querySelector('.cake-hit')!.addEventListener('cake-bite', () => {
  bites++;
  document.querySelector('#cake-message')!.textContent = bites < 3
    ? 'We see you’ve already helped yourself.'
    : 'Good thing we baked two layers.';
});

document.body.classList.add('ready');
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const stage = document.querySelector<HTMLElement>('.stage')!;
  stage.setAttribute('aria-busy', 'true');
  void import('./motion').catch(() => stage.removeAttribute('aria-busy'));
}
