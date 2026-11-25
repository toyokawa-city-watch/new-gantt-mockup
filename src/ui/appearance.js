const appearanceFields = [
  {key:'surface', type:'color', label:'画面の背景', fallback:'#eef1f6'},
  {key:'grid-line', type:'color', label:'罫線', fallback:'#cbd2df'},
  {key:'status', type:'color', label:'状態・選択', fallback:'#246fc4'},
  {key:'planned', type:'color', label:'予定', fallback:'#eaf2fd'},
  {key:'actual', type:'color', label:'実績', fallback:'#e8f6ee'},
  {key:'font-scale', type:'range', label:'文字サイズ', min:85, max:125},
  {key:'spacing-scale', type:'range', label:'余白', min:70, max:130},
  {key:'radius-scale', type:'range', label:'角丸', min:0, max:150}
];
const mutedAppearance = {
  surface:'#f2f2f0', 'grid-line':'#c2c7cb', status:'#526d82',
  planned:'#e8edf1', actual:'#e8efe8'
};

function normalizeAppearance(input) {
  if (!input || typeof input !== 'object') return {};
  const result = {};
  for (const field of appearanceFields) {
    const value = input[field.key];
    if (field.type === 'color' && typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) {
      result[field.key] = value;
    } else if (field.type === 'range' && Number.isFinite(value)) {
      result[field.key] = Math.max(field.min, Math.min(field.max, value));
    }
  }
  return result;
}

function mountAppearance(panel, opener, surface, storage) {
  const storageKey = 'new-gantt-mockup-appearance-v1';
  const fields = panel.querySelector('[data-appearance-fields]');
  let values = {};
  try { values = normalizeAppearance(JSON.parse(storage.getItem(storageKey))); } catch {}
  fields.innerHTML = appearanceFields.map(field => `<label>${field.label}
    <input type="${field.type}" data-appearance-key="${field.key}" ${field.type === 'range' ? `min="${field.min}" max="${field.max}"` : ''}>
    ${field.type === 'range' ? '<output></output>' : ''}</label>`).join('');

  function apply() {
    for (const field of appearanceFields) {
      const value = values[field.key];
      const property = '--ng-style-' + field.key;
      surface.toggleAttribute('data-style-' + field.key, value !== undefined);
      if (value === undefined) surface.style.removeProperty(property);
      else surface.style.setProperty(property, field.type === 'range' ? value / 100 : value);
      const control = fields.querySelector('[data-appearance-key="' + field.key + '"]');
      control.value = value ?? field.fallback ?? 100;
      if (field.type === 'range') control.nextElementSibling.value = control.value + '%';
    }
  }

  function update(patch) {
    values = normalizeAppearance(patch);
    apply();
    try { storage.setItem(storageKey, JSON.stringify(values)); } catch {}
  }

  function setOpen(open) {
    panel.hidden = !open;
    opener.setAttribute('aria-expanded', String(open));
  }

  opener.addEventListener('click', () => setOpen(panel.hidden));
  panel.querySelector('[data-appearance-close]').addEventListener('click', () => {
    setOpen(false);
    opener.focus();
  });
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      setOpen(false);
      opener.focus();
    }
  });
  fields.addEventListener('input', event => {
    const control = event.target;
    const key = control.dataset.appearanceKey;
    if (key) update({...values, [key]:control.type === 'range' ? control.valueAsNumber : control.value});
  });
  panel.querySelector('[data-appearance-muted]').addEventListener('click', () => update({...values,...mutedAppearance}));
  panel.querySelector('[data-appearance-reset]').addEventListener('click', () => update({}));
  panel.querySelector('[data-appearance-move]').addEventListener('click', event => {
    const left = panel.classList.toggle('is-left');
    event.currentTarget.textContent = left ? '右に移動' : '左に移動';
  });
  apply();
}
