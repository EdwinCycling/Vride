(() => {
  const COOKIE = 'icsa_language';
  const LOCAL_LANGUAGE = 'vride-language-v1';
  const SUPPORTED = new Set(['en', 'nl', 'de']);
  const readCookie = () => document.cookie.split(';').map(part => part.trim()).find(part => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const readLocalLanguage = () => {
    if (window.vrideAccountUid) {
      try {
        const accountLanguage = localStorage.getItem(LOCAL_LANGUAGE);
        if (SUPPORTED.has(accountLanguage)) return accountLanguage;
      } catch {}
    }
    const cookieLanguage = readCookie();
    if (SUPPORTED.has(cookieLanguage)) return cookieLanguage;
    try {
      const deviceLanguage = localStorage.getItem(LOCAL_LANGUAGE);
      if (SUPPORTED.has(deviceLanguage)) return deviceLanguage;
    } catch {}
    return 'en';
  };
  let language = readLocalLanguage();
  let messages = {};
  let observer;
  const textState = new WeakMap();
  const attributeState = new WeakMap();
  const normalize = value => value.replace(/\s+/g, ' ').trim();
  const emptyDictionary = {};
  const dynamicTemplates = new WeakMap();
  function templatesFor(dictionary) {
    if (dynamicTemplates.has(dictionary)) return dynamicTemplates.get(dictionary);
    const templates = [];
    for (const [template, translated] of Object.entries(dictionary)) {
      if (!template.includes('{')) continue;
      const parts = template.split(/\{[^}]+\}/g);
      const pattern = new RegExp(`^${parts.map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([\\s\\S]*?)')}$`);
      templates.push({ pattern, translated });
    }
    dynamicTemplates.set(dictionary, templates);
    return templates;
  }
  const translate = (source, variables = {}) => {
    // English remains the default source language; explicit overrides localize
    // Dutch-authored route names/copy without affecting template matching.
    if (language === 'en') return (messages.en?.[source] || source).replace(/\{(\w+)\}/g, (match, key) => variables[key] ?? match);
    const dictionary = messages[language] || emptyDictionary;
    let result = dictionary[source] || source;
    if (result === source) for (const { pattern, translated } of templatesFor(dictionary)) {
      const match = source.match(pattern);
      if (!match) continue;
      let index = 1;
      result = translated.replace(/\{[^}]+\}/g, () => match[index++] || '');
      break;
    }
    return result.replace(/\{(\w+)\}/g, (match, key) => variables[key] ?? match);
  };
  const writeCookie = value => {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${COOKIE}=${value}; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
  };
  if (!SUPPORTED.has(readCookie())) writeCookie(language);
  function translateText(node) {
    const current = node.nodeValue;
    if (!current?.trim()) return;
    let state = textState.get(node);
    if (!state || current !== state.rendered) state = { source: current, rendered: current };
    const phrase = normalize(state.source);
    if (!phrase) return;
    const translated = translate(phrase);
    const next = state.source.replace(phrase, translated);
    if (current !== next) node.nodeValue = next;
    state.rendered = next;
    textState.set(node, state);
  }
  function translateAttribute(element, name) {
    const current = element.getAttribute(name);
    if (current == null || !current.trim()) return;
    let state = attributeState.get(element);
    if (!state) { state = {}; attributeState.set(element, state); }
    let entry = state[name];
    if (!entry || current !== entry.rendered) entry = { source: current, rendered: current };
    const translated = translate(normalize(entry.source));
    if (current !== translated) element.setAttribute(name, translated);
    entry.rendered = translated;
    state[name] = entry;
  }
  function translateElement(element) {
    for (const name of ['title', 'placeholder', 'aria-label', 'aria-description', 'alt', 'content']) translateAttribute(element, name);
  }
  function translateTree(root = document.body) {
    if (!root) return;
    if (root.nodeType === Node.TEXT_NODE) { translateText(root); return; }
    if (root.nodeType === Node.ELEMENT_NODE) translateElement(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        return parent && !['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(parent.tagName)
          ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    while (walker.nextNode()) translateText(walker.currentNode);
    if (root.querySelectorAll) root.querySelectorAll('*').forEach(translateElement);
  }
  function apply() {
    document.documentElement.lang = language;
    document.querySelectorAll('[data-language-selector]').forEach(select => { select.value = language; });
    translateTree();
  }
  function setLanguage(value, { persist = true } = {}) {
    if (!SUPPORTED.has(value)) value = 'en';
    language = value;
    if (persist) {
      try { localStorage.setItem(LOCAL_LANGUAGE, value); } catch {}
      writeCookie(value);
    }
    apply();
    document.dispatchEvent(new CustomEvent('icsa:languagechange', { detail: { language } }));
  }
  document.addEventListener('change', event => {
    if (event.target.matches('[data-language-selector]')) setLanguage(event.target.value);
  });
  window.ICSA_I18N = { get language() { return language; }, setLanguage, t: translate };
  document.dispatchEvent(new CustomEvent('icsa:i18n-ready'));
  fetch('/locales.json?v=42', { cache: 'no-cache' })
    .then(response => response.ok ? response.json() : Promise.reject(new Error('Translations unavailable')))
    .then(dictionary => {
      messages = dictionary;
      apply();
    })
    .catch(() => apply());
  observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'characterData') translateText(record.target);
      else {
        record.addedNodes.forEach(node => {
          if (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.TEXT_NODE) translateTree(node);
        });
        if (record.type === 'attributes') translateAttribute(record.target, record.attributeName);
      }
    }
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title','placeholder','aria-label','aria-description','alt','content'] });
})();
