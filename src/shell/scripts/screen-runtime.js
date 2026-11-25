const mockViewFactories = new Map();

function registerMockView(name, markup, start) {
  mockViewFactories.set(name, {markup, start});
}

function mountMockView(root, name, bridge, {embedded = false} = {}) {
  const factory = mockViewFactories.get(name);
  const owner = root.ownerDocument;
  const host = owner.defaultView;
  const body = owner.createElement('div');
  root.dataset.ui = name;
  body.className = 'ng-view-body';
  body.innerHTML = factory.markup;
  if (embedded) {
    for (const node of body.querySelectorAll('[id]')) {
      node.dataset.viewId = node.id;
      node.id = 'activity-calendar-' + node.id;
    }
    for (const label of body.querySelectorAll('label[for]')) {
      label.htmlFor = 'activity-calendar-' + label.htmlFor;
    }
  }
  root.replaceChildren(body);

  const isLocal = node => node instanceof host.Element && node.closest('[data-ui]') === root;
  const selectors = value => String(value)
    .replace(/(^|[\s,(>+~])body(?=[\s.#:[,>+~)]|$)/g, '$1.ng-view-body')
    .replace(/#([a-zA-Z_][\w-]*)/g, ':is(#$1,[data-view-id="$1"])');
  const selectAll = value => [...root.querySelectorAll(selectors(value))].filter(isLocal);
  const localEvents = new EventTarget();
  const lifetime = new AbortController();
  const observers = [];
  const childViews = [];
  const observe = Base => class extends Base {
    constructor(callback) {
      super(callback);
      observers.push(this);
    }
  };
  const scopeOptions = options => typeof options === 'boolean'
    ? {capture:options, signal:lifetime.signal}
    : {...options, signal:lifetime.signal};
  const whenActive = callback => (...args) => {
    if (!lifetime.signal.aborted) callback(...args);
  };
  const eventHandlers = new Map();
  const document = {
    body, documentElement:root, readyState:'complete',
    get activeElement() { return isLocal(owner.activeElement) ? owner.activeElement : body; },
    createElement:owner.createElement.bind(owner),
    getElementById:id => selectAll('#' + CSS.escape(id))[0] || null,
    querySelector:value => selectAll(value)[0] || null,
    querySelectorAll:selectAll,
    elementFromPoint(x, y) {
      const node = owner.elementFromPoint(x, y);
      return isLocal(node) ? node : null;
    },
    addEventListener(type, listener, options) {
      const wrapped = event => {
        if (event.target === root || isLocal(event.target)) listener.call(document, event);
      };
      const list = eventHandlers.get(listener) || [];
      list.push({type, wrapped, options});
      eventHandlers.set(listener,list);
      root.addEventListener(type, wrapped, scopeOptions(options));
    },
    removeEventListener(type, listener, options) {
      const capture = typeof options === 'boolean' ? options : !!options?.capture;
      const list = eventHandlers.get(listener) || [];
      const index = list.findIndex(entry => entry.type === type &&
        (typeof entry.options === 'boolean' ? entry.options : !!entry.options?.capture) === capture);
      if (index < 0) return;
      root.removeEventListener(type, list.splice(index,1)[0].wrapped, options);
      if (!list.length) eventHandlers.delete(listener);
    },
    dispatchEvent:event => root.dispatchEvent(event)
  };
  const window = {
    parent:bridge, frameElement:root, __EMBED_CAL:embedded,
    get innerWidth() { return root.clientWidth; },
    get innerHeight() { return root.clientHeight; },
    getSelection:host.getSelection.bind(host),
    matchMedia:host.matchMedia.bind(host),
    focus:host.focus.bind(host),
    prompt:host.prompt.bind(host),
    addEventListener(type, fn, options) {
      (type === 'message' || type === 'resize' ? localEvents : host).addEventListener(type,fn,scopeOptions(options));
    },
    removeEventListener(type, fn, options) {
      (type === 'message' || type === 'resize' ? localEvents : host).removeEventListener(type,fn,options);
    },
    dispatchEvent:event => localEvents.dispatchEvent(event)
  };
  const localPoint = (x,y) => {
    const rect = root.getBoundingClientRect();
    return {x:x - rect.left, y:y - rect.top};
  };
  function mountCalendar(pane, callbacks) {
    const child = mountMockView(pane, 'calendar', {...bridge, ...callbacks}, {embedded:true});
    childViews.push(child);
    return child.api;
  }
  const ViewResizeObserver = observe(host.ResizeObserver);
  factory.start({
    document, window, parent:bridge, mountCalendar, localPoint,
    ResizeObserver:ViewResizeObserver,
    MutationObserver:observe(host.MutationObserver),
    setTimeout:(callback, delay, ...args) => host.setTimeout(whenActive(callback), delay, ...args),
    requestAnimationFrame:callback => host.requestAnimationFrame(whenActive(callback))
  });
  new ViewResizeObserver(() => localEvents.dispatchEvent(new Event('resize'))).observe(root);
  const api = {calendar:window.MockCalendar, gantt:window.MockGantt, kousu:window.MockKousu}[name];
  return {api, destroy() {
    lifetime.abort();
    childViews.forEach(child => child.destroy());
    observers.forEach(observer => observer.disconnect());
    root.replaceChildren();
    root.classList.remove('modal-only');
  }, receiveMessage(data) {
    localEvents.dispatchEvent(Object.assign(new Event('message'), {data, source:bridge}));
  }};
}
