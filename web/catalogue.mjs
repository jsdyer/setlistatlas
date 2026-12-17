// Only plain catalogue facts and links enter the app. Keep media URLs out of the data model.
import {keyOf} from './model.mjs'
const clean = x => typeof x==='string'?x.trim():''
const id = x => Number.isSafeInteger(x) && x>0
function appleLink(value){
  try {
    const url=new URL(value)
    if(url.origin==='https://music.apple.com' && !url.username && !url.password) return url.href
  } catch {}
  return ''
}
export function appleRequest(kind,value,store,size=200) {
  if(!/^[a-z]{2}$/i.test(store)) throw new Error('Use a two-letter country code such as CA, GB or US.')
  const artist=kind==='artist'
  if(artist && !clean(value)) throw new Error('Enter an artist name first.')
  if(!artist && !id(value)) throw new Error('Select an artist or a release first.')
  if(!['artist','album','song'].includes(kind)) throw new Error('Unknown catalogue search.')
  const params=new URLSearchParams(artist?{term:value.trim(),entity:'musicArtist'}:{id:value,entity:kind})
  params.set('country',store.toLowerCase())
  params.set('limit',Math.min(200,Math.max(1,Math.trunc(size)||200)))
  return 'https://itunes.apple.com/'+(artist?'search':'lookup')+'?'+params
}
export function parseArtists(data) {
  return data.results.filter(r=>r.wrapperType==='artist' && id(r.artistId) && clean(r.artistName))
    .map(r=>({id:r.artistId,name:r.artistName.trim(),genre:clean(r.primaryGenreName),url:appleLink(r.artistLinkUrl)}))
}
export function parseReleases(data) {
  const groups=new Map()
  for(const r of data.results){
    if(r.wrapperType!=='collection'|| !id(r.collectionId) || !clean(r.collectionName)) continue
    const date=clean(r.releaseDate).slice(0,10)
    groups.set(r.collectionId,{id:r.collectionId,name:r.collectionName.trim(),by:clean(r.artistName),
      date:/^\d{4}-\d\d-\d\d$/.test(date)?date:'',size:Number.isSafeInteger(r.trackCount)?r.trackCount:null,
      url:appleLink(r.collectionViewUrl)})
  }
  return [...groups.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.name.localeCompare(b.name))
}
export function parseSongs(data,albumId){
  return data.results.filter(r=>r.wrapperType==='track' && r.kind==='song' && r.collectionId===albumId && clean(r.trackName))
    .map(r=>({name:r.trackName.trim(),number:r.trackNumber,disc:r.discNumber||1}))
    .sort((a,b)=>a.disc-b.disc||a.number-b.number)
}
export function matchTracks(songs,lists){
  const rows=songs.map(({name,number,disc})=>({name,number,disc,
    hits:lists.map(list=>list.filter(t=>t.key===keyOf(name)).map(t=>t.position))}))
  return {rows,totals:lists.map((_,i)=>rows.filter(row=>row.hits[i].length).length)}
}
export function releasesInRange(releases,{term='',from='',to=''}={}) {
  const needle=term.trim().toLowerCase()
  return releases.filter(r=>r.name.toLowerCase().includes(needle) && (!from || r.date>=from) && (!to || (r.date && r.date<=to)))
}
export function decades(rows) {
  const counts=new Map()
  for(const row of rows){
    if(!row.date) continue
    const decade=Number(row.date.slice(0,3))*10
    counts.set(decade,(counts.get(decade)||0)+1)
  }
  return [...counts].sort(([a],[b])=>a-b)
}

export function phishRequest(value){
  if(/^\d{4}$/.test(value)) return 'https://phish.in/api/v2/shows?year='+value+'&per_page=500'
  if(/^\d{4}-\d\d-\d\d$/.test(value)) return 'https://phish.in/api/v2/shows/'+value
  throw new Error('Enter a four-digit year.')
}
export function phishShow(d,at,expectedDate) {
  if(!/^\d{4}-\d\d-\d\d$/.test(d.date)||expectedDate&&d.date!==expectedDate) throw new Error('Unexpected concert date.')
  const tracks=(d.tracks||[]).filter(t=>clean(t.title)).sort((a,b)=>a.position-b.position)
    .map(t=>({name:t.title.trim(),part:clean(t.set_name),encore:/^Encore/i.test(t.set_name)?true:false}))
  return {source:'phish',artist:'Phish',date:d.date,id:d.date,url:'https://phish.in/'+d.date,
    city:clean(d.venue?.location)||clean(d.venue?.city),venue:clean(d.venue_name),tour:clean(d.tour_name),tracks,fetched:at}
}

// Keep the full printed credit together. A link can only prepare an editable
// search. It never chooses a namesake or makes an Apple request.
export function albumPreset(hash) {
  if(!hash.startsWith('#albums&') || hash.length>2200) return null
  const p=new URLSearchParams(hash.slice(8))
  const artist=p.get('artist')?.trim()
  const store=p.get('store')
  if(!artist || artist.length>150 || /[\p{Cc}\uFFFD]/u.test(artist) ||
     p.getAll('artist').length!==1 || p.getAll('store').length>1 ||
     (store!==null && !/^[a-z]{2}$/i.test(store))) return null
  return {artist,store:store?.toUpperCase()}
}
