// اللغة: عربي (الأصل) أو إنجليزي. الإنجليزي بيترجم كل نص بالصفحة (وكل نص جديد بيطلع) من قاموس en.js.
import { EN } from './en.js';

export let lang = (() => { try { return JSON.parse(localStorage.getItem('tt.lang')) || 'ar'; } catch { return 'ar'; } })();
export function setLang(l) { try { localStorage.setItem('tt.lang', JSON.stringify(l)); } catch {} location.reload(); }

const AR = /[\u0600-\u06FF]/;
const keys = Object.keys(EN).sort((a, b) => b.length - a.length);
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// الكلمة لازم تكون لحالها (مش جزء من كلمة عربية أطول)
const RE = new RegExp('(^|[^\\u0600-\\u06FF])(' + keys.map(escRe).join('|') + ')(?=[^\\u0600-\\u06FF]|$)', 'g');
const cache = new Map();
export function T(s) {
  if (lang !== 'en' || !s || !AR.test(s)) return s;
  let r = cache.get(s); if (r !== undefined) return r;
  const t = s.trim();
  if (EN[t] !== undefined) r = s.replace(t, EN[t]);
  else r = s.replace(RE, (m, pre, k) => pre + EN[k]);
  if (cache.size > 3000) cache.clear();
  cache.set(s, r); return r;
}

const ATTRS = ['placeholder', 'aria-label', 'title', 'data-lbl', 'alt'];
const skip = el => !el || el.closest?.('script,style,[data-noi18n]');
function doText(n) { if (skip(n.parentElement)) return; const v = n.nodeValue, t = T(v); if (t !== v) n.nodeValue = t; }
function doEl(el) {
  if (skip(el)) return;
  for (const a of ATTRS) { const v = el.getAttribute?.(a); if (v && AR.test(v)) { const t = T(v); if (t !== v) el.setAttribute(a, t); } }
}
function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1) return;
  doEl(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n; while ((n = w.nextNode())) n.nodeType === 3 ? doText(n) : doEl(n);
}

export function startEn() {
  document.documentElement.lang = 'en';
  document.documentElement.dir = 'ltr';
  document.documentElement.classList.add('lang-en');
  const go = () => {
    document.title = T(document.title);
    walk(document.body);
    new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'characterData') doText(m.target);
        else if (m.type === 'attributes') doEl(m.target);
        else m.addedNodes.forEach(walk);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  };
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
}
if (lang === 'en') startEn();
// تبديل للإنجليزي بدون ما نعيد تحميل الصفحة (أول مرة من شاشة اللغة)
export function liveEn() { if (lang === 'en') return; lang = 'en'; cache.clear(); try { localStorage.setItem('tt.lang', JSON.stringify('en')); } catch {} startEn(); }
