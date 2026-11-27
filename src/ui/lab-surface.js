// Application adapter. The settings model has no DOM or mock-data dependency.
const labParts = {
  timed:'.ev', today:'.v59-day .v59-chip', week:'.v59-week-items .v59-chip',
  unassigned:'.task[data-issue]', category:'[data-v59-cat]', bar:'.gbar'
};
const labGroupTargets = {
  cards:'.ev,.v59-chip,.task[data-issue],[data-v59-cat]',
  table:'table,.tlbody', controls:'button,input,select,textarea,[role="tab"],[role="menu"],[role="dialog"],.pane,.tip,.toast',
  gantt:'[data-ui="gantt"]', calendar:'[data-ui="calendar"]'
};
const labScreenIds = {'f-cal':'home','f-gantt':'gantt','f-kousu':'activity','f-inbox':'inbox'};
function labNeedsOverride(config, result) {
  return result.source !== '初期値' &&
    (config.theme !== 'fluent-teams' || result.source !== '配色プリセット');
}
const labAnnotations = {
  '.grid-lines':'calendar.time-grid','.track':'calendar.time-track','.v59-chip':'calendar.todo-card',
  '.gbar':'gantt.bar','.tlrow':'gantt.timeline-row','tr[data-key]':'gantt.table-row',
  '.ev':'calendar.time-card','.task[data-issue]':'calendar.unfinished-task',
  '[data-v59-cat]':'calendar.activity-category','[data-view-id="shelf"]':'calendar.unfinished-pane',
  '#f-cal':'screen.home','#f-gantt':'screen.gantt','#f-kousu':'screen.activity','#f-inbox':'screen.inbox',
  '[data-ui="kousu"] [data-ui="calendar"]':'activity.calendar','[data-entry-template]':'calendar.entry-template'
};
function labMountSurface(surface) {
  const matrices = {
    protan:'.567 .433 0 0 0 .558 .442 0 0 0 0 .242 .758 0 0 0 0 0 1 0',
    deutan:'.625 .375 0 0 0 .7 .3 0 0 0 0 .3 .7 0 0 0 0 0 1 0',
    tritan:'.95 .05 0 0 0 0 .433 .567 0 0 0 .475 .525 0 0 0 0 0 1 0'
  };
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.classList.add('lab-matrices');
  svg.setAttribute('aria-hidden','true');
  svg.innerHTML = '<defs>'+Object.entries(matrices).map(([id,values])=>`<filter id="lab-${id}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${values}"/></filter>`).join('')+'</defs>';
  surface.before(svg);
  const style = document.createElement('style');
  document.head.append(style);
  const overrides=document.createElement('style');
  document.head.append(overrides);
  const groups=Object.entries(labStyleRules).map(([property,rules],index)=>({
    property,index,rules,probe:rules.map(([selector])=>selector.replace(/:(?:hover|focus-visible)\b/g,'')).join(',')
  }));
  let applicable=[];
  function activateOverrides() {
    const matched=new Map();
    for(const group of applicable) {
      for(const element of surface.querySelectorAll(group.probe)) {
        if(!getComputedStyle(element).getPropertyValue(group.property)) continue;
        if(!matched.has(element)) matched.set(element,[]);
        matched.get(element).push(group.index);
      }
    }
    for(const element of surface.querySelectorAll('[data-lab-style]')) {
      if(!matched.has(element)) element.removeAttribute('data-lab-style');
    }
    for(const [element,ids] of matched) {
      const value=ids.join(' ');
      if(element.dataset.labStyle!==value) element.dataset.labStyle=value;
    }
  }
  let config = labBlank(), inputMode='real';
  const applied = new WeakMap();
  const roots = () => [...surface.querySelectorAll('[data-ui]')];
  function screenOf(element) { return labScreenIds[element.closest('[data-mock-view]')?.id]; }
  function syncRoots() {
    for (const element of roots()) {
      const group = {calendar:'calendar',gantt:'gantt',kousu:'table',inbox:'table'}[element.dataset.ui];
      const screen = screenOf(element);
      element.dataset.labScreen = screen;
      element.dataset.labInput=inputMode;
      const settings={reduced:config.filter==='still'||surface.classList.contains('reduce-motion')||matchMedia('(prefers-reduced-motion: reduce)').matches};
      for(const field of labFields.filter(field=>labFieldApplies(field,group))) {
        const result=labResolve(config,field,{group,screen});
        if(labNeedsOverride(config,result)) settings[field.key]=result.value;
      }
      const serialized=JSON.stringify(settings), body=element.firstElementChild;
      const previous=applied.get(element);
      if(previous?.serialized!==serialized||previous?.body!==body) {
        applied.set(element,{serialized,body});
        element.dispatchEvent(new CustomEvent('designlabchange',{detail:settings}));
      }
    }
  }
  function annotate() {
    for (const [selector,id] of Object.entries(labAnnotations)) {
      for (const element of surface.querySelectorAll(selector+':not([data-component-id])')) {
        element.dataset.componentId=id;
        const record=element.dataset.uid || element.dataset.entryUid || element.dataset.v59Entry || element.dataset.bar || element.dataset.issue || element.dataset.key || element.dataset.v59Cat;
        if(record) element.dataset.recordId=record.replace(/^i(?=\d)/,'');
      }
    }
  }
  let pending=false;
  const observer=new MutationObserver(()=>{
    if (pending) return;
    pending=true;
    queueMicrotask(()=>{pending=false;syncRoots();annotate();activateOverrides();});
  });
  observer.observe(surface,{childList:true,subtree:true});
  const motionObserver=new MutationObserver(syncRoots);
  motionObserver.observe(surface,{attributes:true,attributeFilter:['class']});
  function declaration(field,value) {
    const key=field.key;
    if (field.type==='choice') {
      if (['card-time','card-status','card-project','card-parent'].includes(key)) {
        return '';
      }
      if (key==='fixed-border') return value==='off'?'--lab-fixed-border-color:transparent;':'';
      if (key==='holidays') return value==='off'?'--lab-holidays:transparent;':'';
      if (value==='off' && ['progress','dependencies','today-line','holidays','row-move','fixed-border','scrollbar','time-label','now-line','minor-grid','drop-preview','ghost'].includes(key)) return `--lab-${key}:none;`;
      if(key==='minor-grid') return value==='off'?'--lab-minor-color:transparent;':'--lab-minor-color:#dde3ed;';
      if(key==='card-wrap') return value==='wrap'?'--lab-card-wrap:normal;--lab-card-overflow:visible;':value==='clip'?'--lab-card-wrap:nowrap;--lab-card-overflow:hidden;':'';
      if(key==='grid') return value==='0'?'--lab-grid:none;':`--lab-grid:revert;--lab-grid-interval:${value};`;
      if(key==='gantt-title') return value==='inside'?'--lab-bar-title:inline;--lab-bar-progress:none;':'';
      if(key==='easing') return `--lab-easing:${value};`;
      return '';
    }
    if (key==='border-scale') return `--lab-border-scale:${value/100}px;`;
    if (key==='shadow') return `--lab-shadow:0 3px 10px rgb(27 48 74 / ${value/100});`;
    if (key==='bar-height') return `--lab-bar-height:${value}px;--lab-bar-top:calc((var(--row) - ${value}px) / 2);`;
    if (key==='status') return `--ng-style-status:${value};`;
    if (['font-scale','spacing-scale','radius-scale','icon-scale','border-scale','shadow','leading','motion'].includes(key)) {
      const property = ['font-scale','spacing-scale','radius-scale'].includes(key) ? '--ng-style-' : '--lab-';
      return `${property}${key}:${value/100};`;
    }
    if (key==='accent') return `--lab-accent:${value};--accent:${value};--accent-strong:${value};--accent-tint:color-mix(in srgb,${value} 14%,white);`;
    return `--lab-${key}:${value}${field.type==='number'&&field.unit?field.unit:''};`;
  }
  function addTarget(css, selector, group, part, screen) {
    let declarations='';
    for (const field of labFields) {
      if(!labFieldApplies(field,group)) continue;
      const result=labResolve(config,field,{group,part,screen});
      if (labNeedsOverride(config,result)) declarations+=declaration(field,result.value);
    }
    for (const [name,fallback] of [['pane',160],['drop',180]]) {
      const motion=labResolve(config,labFields.find(f=>f.key==='motion'),{group,part,screen});
      const length=labResolve(config,labFields.find(f=>f.key===name+'-motion'),{group,part,screen});
      if(motion.source!=='初期値'||length.source!=='初期値') declarations+=`--lab-${name}-duration:${(length.value??fallback)*motion.value/100}ms;`;
    }
    if (declarations) css.push(selector+'{'+declarations+'}');
    for (const field of labFields.filter(f=>f.key.startsWith('card-') && f.choices===showChoice)) {
      const {value}=labResolve(config,field,{group,part,screen});
      const target=`:is(${selector}) [data-lab-detail~="${field.key}"]`;
      if(value==='off'||value==='detail') css.push(target+'{display:none!important}');
      if(value==='always'&&labResolve(config,field,{group,part,screen}).source!=='初期値') css.push(target+'{display:inline!important;visibility:visible}');
      if(value==='always' && (part||screen) && labOwn(config.scopes[part?'part/'+part:'screen/'+screen],field.key)) css.push(target+'{display:revert!important;visibility:visible}');
      if(value==='interaction') css.push(`${target}{display:inline!important;visibility:hidden}:is(${selector}):is(:hover,:focus-within,[aria-expanded="true"]) [data-lab-detail~="${field.key}"]{visibility:visible}`);
    }
  }
  function apply(next,device,pointer) {
    config=next;inputMode=pointer;
    surface.ownerDocument.documentElement.dataset.ngTheme=config.theme;
    surface.dataset.labFilter=config.filter;
    surface.dataset.labDevice=device;
    surface.dataset.labPointer=pointer;
    const css=[];
    if (config.theme==='fluent-teams') addTarget(css, ':root', undefined, undefined, undefined);
    for (const [id,screen] of Object.entries(labScreenIds)) {
      const root='.frames > #'+id;
      addTarget(css,root,undefined,undefined,screen);
      for (const [group,selectors] of Object.entries(labGroupTargets)) {
        const rootMatch=group==={home:'calendar',gantt:'gantt',activity:'table',inbox:'table'}[screen];
        addTarget(css,(rootMatch?root+',':'')+root+' :is('+selectors+')',group,undefined,screen);
      }
      for (const [part,selector] of Object.entries(labParts)) addTarget(css,root+' :is('+selector+')',part==='bar'?'gantt':'cards',part,screen);
    }
    style.textContent=css.join('\n');
    applicable=groups.filter(g=>style.textContent.includes(g.property+':'));
    overrides.textContent=applicable.flatMap(g=>g.rules.map(([selector,declaration])=>
      `:is(${selector})[data-lab-style~="${g.index}"]{${declaration}}`)).join('\n');
    syncRoots();
    annotate();
    activateOverrides();
  }
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',syncRoots);
  return {apply};
}
