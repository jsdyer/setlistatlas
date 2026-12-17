import test from 'node:test'
import assert from 'node:assert/strict'
import {albumPreset,appleRequest,parseArtists,parseReleases,parseSongs,matchTracks,decades,releasesInRange,phishRequest,phishShow} from '../web/catalogue.mjs'
import {compare,manual} from '../web/model.mjs'

test('Artist search accepts bands and stores outside the presets. No setlist fields leave the page.',()=>{
  const url=new URL(appleRequest('artist','St. Paul & The Broken Bones','NZ',9))
  assert.equal(url.origin,'https://itunes.apple.com')
  assert.deepEqual(Object.fromEntries(url.searchParams),{term:'St. Paul & The Broken Bones',entity:'musicArtist',country:'nz',limit:'9'})
  assert.equal(appleRequest('song',501,'GB'),'https://itunes.apple.com/lookup?id=501&entity=song&country=gb&limit=200')
  assert.throws(()=>appleRequest('artist','name','GB&ID=1'))
  assert.throws(()=>appleRequest('artist','  ','CA'))
  assert.throws(()=>appleRequest('album','some-id','CA'))
})
test('Catalogue discards previews and untrusted links, and keeps editions distinct by collection ID',()=>{
  const artist={wrapperType:'artist',artistId:37,artistName:'Try',artistLinkUrl:'javascript:fn()'}
  const edition={wrapperType:'collection',artistId:37,collectionName:'Set',trackCount:22,collectionViewUrl:'https://music.apple.com.invalid/a',artworkUrl100:'example'}
  const data={results:[artist,{...edition,collectionId:1,releaseDate:'2008-01-03T00:00:00Z'},
    {...edition,collectionId:1,releaseDate:'2008-01-03T00:00:00Z'},
    {...edition,collectionId:2,releaseDate:'1995-02-03T00:00:00Z'},{...edition,collectionId:3}]}
  assert.deepEqual(parseArtists(data),[{id:37,name:'Try',genre:'',url:''}])
  const list=parseReleases(data)
  assert.deepEqual(list.map(r=>r.id),[1,2,3])
  assert.equal(list[0].url,'')
  assert.equal('artworkUrl100' in list[0],false)
  assert.deepEqual(decades(list),[[1990,1],[2000,1]])
  assert.deepEqual(releasesInRange(list,{term:'Et',from:'1995-02-03',to:'1998-04-09'}),[list[1]])
  assert.equal(releasesInRange(list,{to:'1995-02-02'}).length,0)
})
test('Multi-disc track order and exact title positions with repeated songs and unmatched versions',()=>{
  const base={wrapperType:'track',kind:'song',collectionId:1,trackNumber:1,previewUrl:'ignored'}
  const songs=parseSongs({results:[{...base,trackName:'Second',discNumber:2},{...base,trackName:'Opening',discNumber:1},
    {...base,collectionId:12,trackName:'Extra'},{...base,kind:'music-video',trackName:'Video'}]},1)
  assert.deepEqual(songs,[{name:'Opening',disc:1,number:1},{name:'Second',disc:2,number:1}])
  const {lists}=compare([manual('A','1 - opening\nSECOND\nOpening'),manual('B','Second (Acoustic)')])
  const match=matchTracks(songs,lists)
  assert.deepEqual(match.totals,[2,0])
  assert.deepEqual(match.rows[0].hits,[[1,3],[]])
})
test('Phish.in joins a whole year to show dates, orders songs and preserves encore set names',()=>{
  assert.equal(phishRequest('1994'),'https://phish.in/api/v2/shows?year=1994&per_page=500')
  assert.equal(phishRequest('1994-07-16'),'https://phish.in/api/v2/shows/1994-07-16')
  assert.throws(()=>phishRequest('1994&per_page=1'))
  const show={date:'1994-07-16',venue:{location:'City'},tracks:[{set_name:'Encore 2',position:3,title:'Finale'},{set_name:'Set 1',title:'Intro',position:1}]}
  assert.throws(()=>phishShow(show,'','1994-07-15'))
  const record=phishShow(show,'','1994-07-16')
  assert.deepEqual(record.tracks.map(t=>t.name),['Intro','Finale'])
  assert.ok(record.tracks[1].encore)
  assert.equal(record.tracks[1].part,'Encore 2')
  assert.equal(record.city,'City')
})

test('Album links prefill a single intact artist, never a request or an artist ID',()=>{
  const artist='Beyoncé & A+B #1'
  const hash='#albums&'+new URLSearchParams({artist,store:'jp'})
  assert.deepEqual(albumPreset(hash),{artist,store:'JP'})
  assert.deepEqual(albumPreset('#albums&artist=Rush'),{artist:'Rush',store:undefined})
  for(const value of ['#albums','#pair=one,two','#albums&artist=%0A','#albums&artist='+('A'.repeat(151)),hash+'&artist=x',hash+'&store=ca','#albums&artist=Rush&store=1A','#albums&artist=X%00X']) {
    assert.equal(albumPreset(value),null)
  }
})
