import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {archiveShow,compare,manual,concertShow,extractTracks,archiveID,catalogueQuery,setlistLink,eventDate} from '../web/model.mjs'
import {config} from '../web/config.mjs'

test('Opening pairs use real recording identifiers with room for additional pairs',()=>{
  const opening=JSON.parse(readFileSync(new URL('../web/opening.json',import.meta.url)))
  const byID=new Map(opening.map(({meta,tracks})=>[meta.identifier,archiveShow(meta,tracks)]))
  const expanded=[...config.pairs,['Extra',opening[0].meta.identifier,opening.at(-1).meta.identifier]]
  for(const [,a,b] of expanded) assert.ok(compare([byID.get(a),byID.get(b)]).lists.every(l=>l.length))
  const first=compare(config.pairs[0].slice(1).map(k=>byID.get(k)))
  assert.equal(first.percent,14)
  assert.deepEqual(first.common,['albanian','rockets fall on rocket falls'])
})
test('Rows keep original spellings and repeated positions, distinct union excludes repeats',()=>{
  const x=compare([manual('A','I\nX\nI'),manual('B','01 - x\n i ')])
  assert.equal(x.percent,100)
  assert.equal(x.lists[0].length,3)
  assert.equal(x.lists[1][0].name,'01 - x')
  assert.equal(x.union,2)
  assert.throws(()=>manual('A',' \n '))
})
test('Concert sections, encore labels and tape handling',()=>{
  const show=concertShow({artist:{name:'a'},eventDate:'02-01-2022',sets:{set:[{song:[{name:'Intro',tape:true}]},{encore:1,song:[{name:'Finale'}]}]}})
  assert.equal(eventDate(show.date),'2 Jan 2022')
  assert.equal(compare([show,null]).lists[0][0].encore,1)
  assert.equal(compare([show,null],{tapes:true}).lists[0].length,2)
})
test('Archive query and track order, no duplicate source encoding',()=>{
  const q=new URL(catalogueQuery({artistName:'A & B',cityName:'Edinburgh'},2,9))
  assert.equal(q.searchParams.get('q'),'collection:etree AND creator:"A & B" AND coverage:"Edinburgh"')
  assert.equal(q.searchParams.get('page'),'2')
  assert.deepEqual(extractTracks({files:[{title:'A',source:'original',name:'a.flac'},
    {title:'B',track:'02/02',format:'VBR MP3'},{title:'A',track:'01/02',format:'VBR MP3'}]}),['A','B'])
  for(const id of ['../foo','bad#foo','https://other.test/','x?foo','.',null]) assert.equal(archiveID(id),false)
  assert.equal(setlistLink('javascript:void(0)'),'https://www.setlist.fm/')
})

import {movements} from '../web/model.mjs'
test('Moves use original positions before filtering and first entry when a title repeats',()=>{
  const x=compare([manual('A','Intro\nX\nY\nX'),manual('B','X\nY\nIntro\nY')])
  assert.deepEqual(movements(x.lists)[0],{key:'intro',name:'Intro',from:1,to:3})
})
