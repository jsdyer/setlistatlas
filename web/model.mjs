const string = x => (Array.isArray(x) ? x.join(' / ') : typeof x==='string' ? x : '').trim()
export const archiveID = id => typeof id === 'string' && /^[\w][\w.-]{0,250}$/.test(id)
export function setlistLink(url) {
  try {
    const u = new URL(url)
    if (u.protocol==='https:' && ['www.setlist.fm','setlist.fm'].includes(u.host) && !u.username && !u.password) return u.href
  } catch {}
  return 'https://www.setlist.fm/'
}

export function catalogueQuery(filters, page, rows) {
  const terms = ['collection:etree']
  for (const [field, value] of Object.entries({creator:filters.artistName,coverage:filters.cityName,venue:filters.venueName,year:filters.year,date:filters.date})) {
    if (value) terms.push(field+':"'+value.replace(/[\\"]/g,'\\$&')+'"')
  }
  if (terms.length<2) throw new Error('Enter an artist, place, venue or year.')
  const url=new URL('https://archive.org/advancedsearch.php')
  url.searchParams.set('q',terms.join(' AND '))
  for (const name of ['identifier','title','creator','coverage','venue','date']) url.searchParams.append('fl[]',name)
  url.searchParams.set('rows',rows)
  url.searchParams.set('page',page)
  url.searchParams.set('output','json')
  return url.href
}
export function archiveShow(meta, tracks = [], fetched = '') {
  if(!archiveID(meta.identifier)) throw new Error('Invalid recording identifier.')
  return {source:'archive', id:meta.identifier, artist:string(meta.creator)||string(meta.title),
    date:string(meta.date).slice(0,10), city:string(meta.coverage), venue:string(meta.venue),
    url:'https://archive.org/details/'+meta.identifier, fetched, tracks:tracks.map(name=>({name}))}
}
export function extractTracks(data) {
  // One encoding per recording. Do not count a derivative and its source twice.
  const candidates=data.files.filter(f=>string(f.title))
  const mp3=candidates.filter(f=>f.format==='VBR MP3')
  const files=mp3.length ? mp3 : candidates.filter(f=>f.source==='original' && /\.(flac|mp3|wav|shn|ogg|m4a)$/i.test(f.name))
  const index=f=>parseInt(f.track,10)
  const positions=files.map(index)
  const numbered=positions.every(Number.isFinite) && new Set(positions).size===files.length
  if(numbered) files.sort((a,b)=>index(a)-index(b))
  return files.map(f=>string(f.title))
}
export function concertShow(s,fetched) {
  const venue=s.venue||{}, city=venue.city||{}
  const tracks=[]
  for(const block of s.sets?.set||s.set||[]){
    for(const song of block.song||[]) {
      if(string(song.name)) tracks.push({name:song.name, tape:!!song.tape, part:block.name, encore:block.encore,
        cover:song.cover, with:song.with})
    }
  }
  return {source:'concerts',id:s.id,url:setlistLink(s.url),artist:s.artist.name,artistURL:s.artist.url,
    venue:venue.name,venueURL:venue.url,city:[city.name,city.stateCode||city.state,city.country?.name].filter(Boolean).join(', '),
    tour:s.tour?.name,date:s.eventDate.split('-').reverse().join('-'),tracks,fetched}
}
export function manual(title,lines) {
  const tracks=lines.split(/\r?\n/).map(name=>name.trim()).filter(Boolean).map(name=>({name}))
  if(!tracks.length) throw new Error('Enter at least one song title per concert.')
  return {artist:title.trim()||'Your list',source:'paste',tracks}
}
export function eventDate(value) {
  return /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) ?
    new Date(value+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}) : value
}
export function keyOf(title) {
  return string(title).replace(/^\d{1,3}\s*[-.)]\s+/,'').normalize('NFC').toLowerCase().trim().replace(/\s+/g,' ')
}
export function compare(pair,{tapes=false}={}) {
  const lists=pair.map(show=>(show?.tracks||[]).filter(t=>!t.tape||tapes)
    .map((t,i)=>({...t,key:keyOf(t.name)||t.name,position:i+1})))
  const ids=lists.map(list=>new Set(list.map(t=>t.key)))
  const common=[...ids[0]].filter(k=>ids[1].has(k))
  const union=ids[0].size+ids[1].size-common.length
  return {lists,ids,common,union,exclusive:ids.map(s=>s.size-common.length),
    percent:union?Math.round(common.length/union*100):null}
}

// Compare the first occurrence of a shared title in each list, even for reprises.
export function movements(lists) {
  const positions=lists.map(list=>new Map(list.slice().reverse().map(t=>[t.key,t])))
  const changes=[]
  for(const [key,a] of positions[0]) {
    const b=positions[1].get(key)
    if(b && a.position!==b.position) changes.push({key,from:a.position,to:b.position,name:a.name})
  }
  return changes.sort((x,y)=>Math.abs(y.to-y.from)-Math.abs(x.to-x.from)||x.from-y.from)
}
export function cleanNumber(name) {
  return string(name).replace(/^\d{1,3}\s*[-.)]\s+/,'') || name
}
