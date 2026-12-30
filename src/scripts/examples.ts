const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const operator = get<HTMLSelectElement>('operator');
const value = get<HTMLInputElement>('value');
const upper = get<HTMLInputElement>('upper');
const signs: Record<string, string> = { greaterThan: '>', lessThan: '<', between: 'BETWEEN', in: 'IN', like: 'LIKE' };
const number = (input: HTMLInputElement) => Math.min(999999, Math.max(0, Math.trunc(input.valueAsNumber || 0)));
function updateQuery() {
  const op = operator.value;
  const field = op === 'like' ? 'title' : 'view_count';
  const sign = signs[op];
  const first = number(value);
  const second = number(upper);
  let argument = String(first);
  let binding = ':v0';
  if (op === 'like') argument = "'%" + value.value.replaceAll('\\', '\\\\').replaceAll("'", "\\'") + "%'";
  if (op === 'in') {
    argument = '[' + first + ', ' + second + ']';
    binding = '(:v0, :v1)';
  }
  if (op === 'between') {
    argument = first + ', ' + second;
    binding += ' AND :v1';
  }
  get('old-query').textContent = op === 'between'
    ? "$query->where(fn ($exp) => $exp->between('view_count', " + argument + "));"
    : "$query->where(['" + field + " " + sign + "' => " + argument + "]);";
  get('new-query').textContent = "$query->where(['" + field + "' => " + op + "(" + argument + ")]);";
  get('sql').textContent = 'WHERE ' + field + ' ' + sign + ' ' + binding;
}

function selectOperator() {
  const text = operator.value === 'like';
  get('value-label').textContent = text ? 'Text' : 'Views';
  get('upper-label').hidden = !['between', 'in'].includes(operator.value);
  get('join-label').textContent = operator.value === 'in' ? 'Or' : 'And';
  if (text !== (value.type === 'text')) {
    value.type = text ? 'text' : 'number';
    value.value = text ? 'cake' : '1000';
  }
  updateQuery();
}
operator.onchange = selectOperator;
value.oninput = upper.oninput = updateQuery;
selectOperator();

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, reduced.matches ? 0 : ms));
const resolve = get<HTMLButtonElement>('resolve');
resolve.onclick = async () => {
  resolve.disabled = true;
  const output = get('resolution');
  output.textContent = 'ArticlesController';
  for (const service of ['ArticleFeed', 'ArticleRepository', 'Ready']) {
    await wait(350);
    output.textContent += ' → ' + service;
  }
  resolve.disabled = false;
};

function uuidExample(output: HTMLOutputElement) {
  const timestamp = Date.now().toString(16).padStart(12, '0');
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  bytes[0] = (bytes[0] & 15) | 112;
  bytes[2] = (bytes[2] & 63) | 128;
  const suffix = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
  const mark = document.createElement('mark');
  mark.textContent = timestamp.slice(0, 8) + '-' + timestamp.slice(8);
  output.replaceChildren(mark, '-' + suffix.slice(0,4) + '-' + suffix.slice(4,8) + '-' + suffix.slice(8));
}

document.querySelectorAll<HTMLElement>('[data-example]').forEach(card => {
  const button = card.querySelector('button')!;
  const output = card.querySelector('output')!;
  const initial = output.textContent;
  const label = button.textContent;
  let active = false;
  button.onclick = async () => {
    active = !active;
    if (card.dataset.example === 'uuid') return uuidExample(output);
    if (card.dataset.example === 'stream') {
      button.disabled = true;
      output.textContent = '200 OK';
      for (let i = 1; i <= 3; i++) {
        await wait(400);
        output.textContent += '\n← Article ' + i;
      }
      button.disabled = false;
      button.textContent = 'Stream again';
      return;
    }
    if (!active) {
      output.textContent = initial;
      button.textContent = label;
      return;
    }
    switch (card.dataset.example) {
      case 'html': {
        const bold = document.createElement('b');
        bold.textContent = 'Featured';
        output.replaceChildren(bold);
        button.textContent = 'Escape as text';
        break;
      }
      case 'json':
        output.textContent = '{"id":} → invalid JSON';
        button.textContent = 'Try valid JSON';
        break;
      case 'tree':
        output.textContent = '▾ Articles\n  ├─ News\n  └─ Guides ← current';
        button.textContent = 'Collapse the menu';
        break;
      case 'cache':
        output.textContent = '$ bin/cake attributes warm\n✓ Cache built';
        button.textContent = 'List attributes';
        break;
    }
  };
});
