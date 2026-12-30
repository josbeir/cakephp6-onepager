const desktop = matchMedia('(min-width:961px) and (min-height:760px) and (prefers-reduced-motion:no-preference)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function animateChanges(editor: HTMLElement, oldLines: string[] = []) {
  if (reduced.matches) return;
  const lines = editor.querySelectorAll<HTMLElement>('.selected .line');
  lines.forEach((line, i) => {
    if (!line.textContent?.trim() || oldLines.includes(line.textContent.trimEnd())) return;
    line.animate([
      { transform: 'translateX(10px)', backgroundColor: '#fd4a561c' },
      { transform: 'translateX(0px)', backgroundColor: 'transparent' },
    ], { duration: 330, delay: i * 22, easing: 'ease-out', fill: 'backwards' });
  });
}

function setupEditor(editor: HTMLElement) {
  const versions = editor.querySelectorAll<HTMLButtonElement>('[data-version]');
  const snippets = editor.querySelectorAll<HTMLElement>('[data-code]');
  const demo = editor.querySelector<HTMLElement>('[data-demo]');
  function select(version: string) {
    const old = editor.querySelector('.selected')?.textContent?.split('\n') ?? [];
    versions.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.version === version)));
    snippets.forEach(snippet => snippet.classList.toggle('selected', snippet.dataset.code === version));
    if (demo) demo.hidden = version === '5';
    if (old.length) animateChanges(editor, old);
  }
  select('6');
  versions.forEach(button => button.onclick = () => select(button.dataset.version!));

  const copy = editor.querySelector<HTMLButtonElement>('.copy')!;
  copy.onclick = async () => {
    const code = editor.querySelector('.selected code')!;
    try {
      await navigator.clipboard.writeText(code.textContent ?? '');
      copy.classList.add('copied');
      copy.setAttribute('aria-label', 'Copied');
      setTimeout(() => {
        copy.classList.remove('copied');
        copy.setAttribute('aria-label', 'Copy code');
      }, 1800);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
      copy.title = 'Code selected. Use your device’s copy command.';
    }
  };

  if (!demo) return;
  const output = demo.querySelector('output')!;
  const button = demo.querySelector('button');
  const input = demo.querySelector('input');
  function highlight(pattern: string) {
    editor.querySelectorAll('.selected .line').forEach(line =>
      line.classList.toggle('pulse', Boolean(pattern) && !!line.textContent?.includes(pattern)));
  }
  if (input) {
    const validate = () => {
      const valid = input.validity.valid;
      output.textContent = valid ? '✓ Valid email' : 'Enter a valid email address.';
      input.setAttribute('aria-invalid', String(!valid));
      highlight(input.value ? 'Email]' : 'NotEmptyString]');
    };
    input.oninput = validate;
    validate();
  } else if (button) {
    const patch = demo.dataset.demo === 'patch';
    const action = button.textContent;
    let applied = false;
    function render() {
      button!.textContent = applied ? 'Reset' : action;
      if (patch) {
        output.textContent = applied ? 'email → ada@example.org · role → member (admin rejected)' : 'email → old@example.org · role → member';
      } else {
        output.textContent = applied ? '{"username":"ada","display_name":"@ada"}' : '{"username":"ada","internal_id":42}';
      }
      highlight(applied ? (patch ? '#[Guarded]' : '#[Virtual]') : '');
    }
    button.onclick = () => { applied = !applied; render(); };
    render();
  }
}

function setupWalk(walk: HTMLElement) {
  const steps = Array.from(walk.querySelectorAll<HTMLElement>('[data-step]'));
  const rail = walk.querySelector<HTMLElement>('.rail-links')!;
  const links = Array.from(rail.querySelectorAll('a'));
  const editors = steps.map(step => step.querySelector<HTMLElement>('[data-editor]')!);
  const dock = document.createElement('div');
  dock.className = 'dock';
  const column = document.createElement('div');
  const container = walk.querySelector<HTMLElement>('.steps')!;
  let active = -1;
  editors.forEach(setupEditor);

  function showLink(link: HTMLAnchorElement) {
    if (rail.scrollWidth <= rail.clientWidth) return;
    rail.scrollTo({
      left: link.offsetLeft - (rail.clientWidth - link.offsetWidth) / 2,
      behavior: reduced.matches || desktop.matches ? 'instant' : 'smooth',
    });
  }

  function sync() {
    // On stacked layouts keep the current tab while its code is still in view.
    const marker = desktop.matches ? innerHeight * .5 : rail.getBoundingClientRect().bottom + 80;
    const index = Math.max(0, steps.findLastIndex(step => step.getBoundingClientRect().top <= marker));
    if (active === index) return;
    active = index;
    links.forEach((link, i) => {
      if (i === index) link.setAttribute('aria-current', 'step');
      else link.removeAttribute('aria-current');
    });
    showLink(links[index]);
    if (!desktop.matches) {
      if (editors[index].getBoundingClientRect().top < innerHeight) animateChanges(editors[index]);
      return;
    }
    editors.forEach((editor, i) => editor.hidden = i !== index);
    animateChanges(editors[index]);
  }

  // Move the existing editors instead of cloning stateful form controls.
  function layout() {
    active = -1;
    if (desktop.matches) {
      column.append(...steps);
      dock.append(...editors);
      container.replaceChildren(column, dock);
    } else {
      editors.forEach((editor, i) => {
        editor.hidden = false;
        steps[i].append(editor);
      });
      container.replaceChildren(...steps);
    }
    sync();
  }
  layout();
  new ResizeObserver(() => showLink(links[active])).observe(rail);
  desktop.addEventListener('change', layout);
  window.addEventListener('resize', sync);
  let frame = 0;
  window.addEventListener('scroll', () => {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; sync(); });
  }, { passive: true });
}

document.querySelectorAll<HTMLElement>('[data-walk]').forEach(setupWalk);
