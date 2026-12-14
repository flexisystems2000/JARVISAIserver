'use strict';
const axios = require('axios');
const STARHUB_RAW_BASE = 'https://raw.githubusercontent.com/flexisystems2000/StarHub-WAEC-Mock/main';
const ALOC_DATASET_PATH = 'aloc-questions-2027-chapter-1-revised.json';
const W2W_FILES = [
'wounds-to-wings-chapter-1-reality-check.json','wounds-to-wings-chapter-2-fragility.json',
'wounds-to-wings-chapter-3-the-tides.json','wounds-to-wings-chapter-4-reasons-and-reality.json',
'wounds-to-wings-chapter-5-through-the-milestone.json','wounds-to-wings-chapter-6-gratitude.json',
'wounds-to-wings-chapter-7-the-verdict.json','wounds-to-wings-chapter-8-the-written-words.json',
'wounds-to-wings-chapter-9-the-four-letters-of-love.json','wounds-to-wings-chapter-10-the-cost-of-freedom.json',
'wounds-to-wings-chapter-11-collision.json'
];
const SUBJECT_ALIASES = {
 english:['english','english-language','use-of-english'], mathematics:['mathematics','maths','math'],
 accounting:['accounting','financial-accounting'], englishlit:['englishlit','literature','literature-in-english','english-literature'],
 civiledu:['civiledu','civic','civic-education'], crk:['crk','christian-religious-knowledge'],
 irk:['irk','islamic-religious-knowledge']
};
let cachedBank = null, cacheExpiresAt = 0, loadPromise = null, w2wPromise = null, w2wLoaded = false;
const recentlyServed = new Map();
function normalizeSubject(value) {
 return String(value || '').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
}
function subjectMatches(question, requestedSubject) {
 const requested=normalizeSubject(requestedSubject), aliases=SUBJECT_ALIASES[requested] || [requested];
 const actual=normalizeSubject(question?.subject || question?.subjectSlug || '');
 return aliases.includes(actual) || aliases.some(alias => actual.startsWith(alias + '-'));
}
function normalizeOptions(options={}) {
 const source=options && typeof options==='object' ? options : {}, out={};
 for (const letter of ['A','B','C','D']) {
  const value=source[letter] ?? source[letter.toLowerCase()];
  if (value!=null && String(value).trim()) out[letter.toLowerCase()]=String(value);
 }
 return out;
}
function normalizeSection(section) {
 if (typeof section==='string') return section.trim();
 if (!section || typeof section!=='object') return '';
 return String(section.passage || section.text || section.content || section.body || section.description || '').trim();
}
function toQuizQuestion(item, requestedSubject) {
 if (!item || typeof item!=='object') return null;
 const question=String(item.text || item.question || '').trim();
 const option=normalizeOptions(item.options || item.option);
 const answer=String(item.correctAnswer || item.answer || '').trim().toUpperCase();
 if (!question || !['a','b','c','d'].every(k=>option[k]) || !/^[A-D](?:\b|[.)\s:-])?/.test(answer)) return null;
 const image=String(item.imageUrl || item.image_url || '');
 return {
  ...item,id:item.id || null,question,option,answer:answer.match(/^[A-D]/)[0],
  solution:String(item.solution || item.explanation || item.rationale || ''),
  subject:String(item.subject || requestedSubject),subjectSlug:normalizeSubject(requestedSubject),
  section:normalizeSection(item.section || item.passage || item.comprehension),
  imageUrl:/^https?:\/\//i.test(image) ? image : null,year:item.year || null,source:'starhub'
 };
}
async function fetchJson(url) {
 const response=await axios.get(url,{timeout:30000,maxContentLength:25*1024*1024,maxBodyLength:25*1024*1024,responseType:'json'});
 if (!Array.isArray(response.data)) throw new Error('StarHub dataset is not a JSON question array: '+url);
 return response.data;
}
async function loadBank(includeW2w=false) {
 if (!cachedBank || Date.now()>=cacheExpiresAt) {
  if (!loadPromise) {
   loadPromise=(async()=>{
    const base=String(process.env.STARHUB_RAW_BASE || STARHUB_RAW_BASE).replace(/\/$/,'');
    const mainUrl=String(process.env.STARHUB_QUESTION_BANK_URL || (base+'/'+ALOC_DATASET_PATH));
    const questions=await fetchJson(mainUrl);
    const byId=new Map();
    for (const item of questions) if (item && item.id) byId.set(String(item.id),item);
    cachedBank=[...byId.values()];
    cacheExpiresAt=Date.now()+10*60*1000;
    w2wLoaded=false;
    console.info('[STARHUB] Main question bank loaded:',cachedBank.length,'records');
    return cachedBank;
   })();
  }
  try { await loadPromise; } finally { loadPromise=null; }
 }
 if (includeW2w && !w2wLoaded) {
  if (!w2wPromise) {
   w2wPromise=(async()=>{
    const base=String(process.env.STARHUB_RAW_BASE || STARHUB_RAW_BASE).replace(/\/$/,'');
    const chapters=await Promise.allSettled(W2W_FILES.map(file=>fetchJson(base+'/'+file)));
    const byId=new Map(cachedBank.map(item=>[String(item.id),item]));
    for (const result of chapters) {
     if (result.status!=='fulfilled') {
      console.warn('[STARHUB] Wounds to Wings chapter unavailable:',result.reason?.message || 'unknown error');
      continue;
     }
     for (const item of result.value) if (item && item.id && !byId.has(String(item.id))) byId.set(String(item.id),item);
    }
    cachedBank=[...byId.values()];
    w2wLoaded=true;
    console.info('[STARHUB] Wounds to Wings chapter bank loaded; total unique records:',cachedBank.length);
   })();
  }
  try { await w2wPromise; } finally { w2wPromise=null; }
 }
 return cachedBank;
}
async function getStarHubQuestion(subject) {
 const bank=await loadBank(normalizeSubject(subject)==='english');
 const candidates=bank.filter(item=>subjectMatches(item,subject) && String(item.examType || item.exam || 'jamb').toLowerCase()==='jamb');
 const valid=candidates.map(item=>toQuizQuestion(item,subject)).filter(Boolean);
 if (!valid.length) return null;
 const key=normalizeSubject(subject), recent=recentlyServed.get(key) || new Set();
 let available=valid.filter(item=>!item.id || !recent.has(String(item.id)));
 if (!available.length) { recent.clear(); available=valid; }
 const selected=available[Math.floor(Math.random()*available.length)];
 if (selected.id) {
  recent.add(String(selected.id));
  while (recent.size>Math.max(20,Math.floor(valid.length*0.15))) recent.delete(recent.values().next().value);
 }
 recentlyServed.set(key,recent);
 return selected;
}
function clearCache() { cachedBank=null; cacheExpiresAt=0; loadPromise=null; w2wPromise=null; w2wLoaded=false; recentlyServed.clear(); }
module.exports={getStarHubQuestion,toQuizQuestion,normalizeOptions,normalizeSection,subjectMatches,clearCache};
