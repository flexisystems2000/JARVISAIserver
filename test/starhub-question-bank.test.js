'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {toQuizQuestion,normalizeOptions,normalizeSection,subjectMatches,clearCache}=require('../starhubQuestionBank');
test('maps StarHub records into JARVIS quiz shape',()=>{
 const q=toQuizQuestion({id:'q1',text:'Read and answer.',options:{A:'One',B:'Two',C:'Three',D:'Four'},correctAnswer:'C',subject:'english',section:'Passage.',imageUrl:'https://example.com/a.png',year:2027},'english');
 assert.equal(q.question,'Read and answer.');
 assert.deepEqual(q.option,{a:'One',b:'Two',c:'Three',d:'Four'});
 assert.equal(q.answer,'C'); assert.equal(q.section,'Passage.');
 assert.equal(q.imageUrl,'https://example.com/a.png'); assert.equal(q.year,2027);
 assert.equal(q.source,'starhub');
});
test('rejects malformed question records',()=>{
 assert.equal(toQuizQuestion({text:'No options',correctAnswer:'A'},'english'),null);
 assert.deepEqual(normalizeOptions({A:'a',b:'b',C:'c',d:'d'}),{a:'a',b:'b',c:'c',d:'d'});
});
test('normalizes passage shapes',()=>{
 assert.equal(normalizeSection(' Passage '),'Passage');
 assert.equal(normalizeSection({passage:'Nested'}),'Nested');
 assert.equal(normalizeSection(null),'');
});
test('matches subject aliases',()=>{
 assert.equal(subjectMatches({subject:'english-language'},'english'),true);
 assert.equal(subjectMatches({subject:'financial-accounting'},'accounting'),true);
 assert.equal(subjectMatches({subject:'physics'},'chemistry'),false);
});
test('cache reset is safe',()=>{clearCache();});
