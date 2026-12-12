import {config} from './config.mjs'
import {compare,eventDate} from './model.mjs'
import {appleRequest,parseArtists,parseReleases,parseSongs,matchTracks,decades,releasesInRange} from './catalogue.mjs'

export function installAlbums({$,node,button,link,get,stamp,credit,getPair}) {
  let store='', releases=[], artist, album, songs=[], decade=null, busy=false, nextCall=0
  let lastPair=[], at='', tracksAt=''
  const note=text=>$('catalogueNote').textContent=text
  function go(id) {
    if($('albumDesk').hidden)return
    $(id).focus({preventScroll:true})
    $(id).scrollIntoView({block:'nearest'})
  }
  function freeze(active){
    busy=active
    for(const b of $('albumDesk').querySelectorAll('button,input,select')) b.disabled=active
    $('albumDesk').setAttribute('aria-busy',String(active))
  }
  async function request(url,fn){
    if(busy)return
    freeze(true)
    try {
      // Pace the whole catalogue, regardless of whether the visitor changes stores.
      const wait=nextCall-Date.now()
      if(wait>0){
        note('Waiting for Apple’s request interval…')
        await new Promise(resolve=>setTimeout(resolve,wait))
      }
      nextCall=Date.now()+3200
      note('Looking up the iTunes catalogue…')
      const data=await get(url)
      if(!Array.isArray(data?.results)) throw new Error('Unexpected catalogue response.')
      fn(data,stamp(new Date().toISOString()))
    } catch {
      note('Could not load the iTunes catalogue. Check the store code and try again shortly. Your shows are unchanged.')
    } finally { freeze(false) }
  }
  const examples=$('artistExamples')
  for (const name of config.artistExamples) examples.append(button(name,()=>{
    $('artistName').value=name
    $('artistName').focus()
  }))
  $('store').value=config.catalogueStore
  $('artistName').value=config.artistExamples[0]||''
  $('artistSearch').onsubmit=e=>{
    e.preventDefault()
    const region=$('store').value.toUpperCase()
    const name=$('artistName').value.trim()
    if(!name){note('Enter an artist name first.');return}
    request(appleRequest('artist',name,region,config.artistLimit),(data,when)=>{
      const artists=parseArtists(data)
      store=region
      artist=album=null
      releases=songs=[]
      $('discography').hidden=true
      $('timelineHelp').hidden=false
      $('albumHeading').textContent='Which album tracks appeared live?'
      $('artists').replaceChildren(...artists.map(a=>{
        const b=button(a.name,()=>loadReleases(a))
        b.dataset.id=a.id
        b.append(node('small',[a.genre,'ID '+a.id].filter(Boolean).join(' · ')))
        return b
      }))
      note(artists.length?'Choose a match for “'+name+'” in '+store+' · '+when+'.':'No artists found. Check the spelling or try another store.')
    })
  }
  function loadReleases(a){
    request(appleRequest('album',a.id,store),(data,when)=>{
      releases=parseReleases(data)
      artist=a
      at=when
      album=null
      $('trackMatches').hidden=true
      $('discography').hidden=!releases.length
      $('albumHeading').textContent=artist.name
      $('timelineHelp').hidden=!!releases.length
      for(const b of $('artists').children)b.setAttribute('aria-pressed',String(b.dataset.id===String(a.id)))
      if(!releases.length){
        note('No releases returned for '+a.name+' in '+store+'. Try another artist or store.')
        return
      }
      $('releaseCredit').replaceChildren(artist.url?link(artist.url,'Apple Music · '+store):'Apple · '+store,
        ' · '+at+'. Dates refer to store editions, including singles, EPs, live albums and reissues. Apple may omit releases or return only the first 200.')
      $('releaseText').value=''
      $('period').value=''
      decade=null
      const buckets=decades(releases)
      const most=Math.max(1,...buckets.map(b=>b[1]))
      $('decades').replaceChildren(...buckets.map(([year,count])=>{
        const b=button(year+'s',()=>{decade=year===decade?null:year;renderList()})
        b.dataset.year=year
        b.style.setProperty('--bar',(100*count/most)+'%')
        b.append(node('b',String(count)))
        return b
      }))
      renderList()
      note('Choose a release to compare its songs with your shows.')
      go('albumHeading')
    })
  }
  function renderList(){
    const period=$('period').selectedOptions[0]?.value||''
    const [from,to]=period.split('|')
    const rows=releasesInRange(releases,{term:$('releaseText').value,from,to})
      .filter(r=>!decade||r.date.startsWith(String(decade/10)))
    for(const b of $('decades').children)b.setAttribute('aria-pressed',String(Number(b.dataset.year)===decade))
    $('releaseCount').textContent=rows.length+' of '+releases.length+' releases'+(decade?' · '+decade+'s':'')+
      (rows.length?' · Pick one to see the tracks.':' · Clear a filter or select the same decade again.')
    $('releases').replaceChildren(...rows.map(r=>{
      const b=button('',()=>choose(r))
      b.dataset.id=r.id
      b.setAttribute('aria-pressed',String(r.id===album?.id))
      b.append(node('time',r.date||'Undated'),node('strong',r.name),
        node('small',r.by&&r.by!==artist.name?r.by:r.size===null?'':r.size+' tracks'))
      return b
    }))
  }
  $('releaseText').oninput=$('period').onchange=renderList
  function choose(r){
    request(appleRequest('song',r.id,store),(data,when)=>{
      songs=parseSongs(data,r.id)
      tracksAt=when
      album=r
      $('matchedOnly').checked=false
      renderMatches()
      for(const b of $('releases').children)b.setAttribute('aria-pressed',String(String(r.id)===b.dataset.id))
      note('Selected '+r.name+' · '+when)
      go('recordName')
      if(!$('albumDesk').hidden)$('trackMatches').scrollIntoView({block:'start'})
    })
  }
  function renderMatches(){
    if(!album)return
    const pair=getPair()
    const {lists}=compare(pair,{tapes:$('tape').checked})
    const {rows,totals}=matchTracks(songs,lists)
    $('trackMatches').hidden=false
    const mismatch=pair.some(s=>s&&s.source!=='paste'&&s.artist.toLowerCase()!==artist.name.toLowerCase())
    $('recordName').replaceChildren(album.url?link(album.url,album.name):album.name)
    $('matchesCount').textContent=(rows.length?
      'Matching tracks · '+['A','B'].map((letter,i)=>letter+' '+(pair[i]?totals[i]+'/'+rows.length:'unselected')).join(' · ')+
      (album.size!==null && album.size!==rows.length?' · '+album.size+' items listed, '+rows.length+' songs returned.':''):
      'No track titles returned for this edition.')+' · '+tracksAt+(mismatch?' · The artist names differ. These are title matches only.':'')
    const disks=new Set(songs.map(s=>s.disc)).size
    $('matchCheck').hidden=!totals.some(Boolean)
    if($('matchCheck').hidden)$('matchedOnly').checked=false
    const visible=$('matchedOnly').checked?rows.filter(r=>r.hits.some(list=>list.length)):rows
    $('studio').replaceChildren(...visible.map(({name,number,disc,hits})=>{
      const line=node('div','','songline')
      const pos=(disks>1?disc+'.':'')+(number||'')
      line.append(node('span',pos+'  '+name))
      hits.forEach((positions,i)=>{
        const letter=i?'B':'A'
        const marker=node('b',letter+' '+(positions.length?'#'+positions.join(', #'):'—'))
        if(positions.length)marker.dataset.side=letter
        line.append(marker)
      })
      return line
    }))
  }
  $('matchedOnly').onchange=renderMatches
  $('closeTracks').onclick=()=>{
    album=null
    $('trackMatches').hidden=true
    renderList()
    go('releasesHeading')
  }
  return function update(){
    const pair=getPair()
    const dates=pair.map(s=>s?.date).filter(Boolean).sort()
    $('reference').replaceChildren(...pair.map((s,i)=>{
      const box=node('article','','ticket')
      box.dataset.side=i?'B':'A'
      box.append(node('strong',box.dataset.side+' · '+(s?.artist||'Choose a show')))
      if(s) box.append(node('span',[s.city,eventDate(s.date)].filter(Boolean).join(' · ')),credit(s))
      return box
    }))
    if(lastPair.some((p,i)=>p!==pair[i])||!lastPair.length){
      lastPair=[...pair]
      const period=$('period')
      period.replaceChildren(new Option('All dates',''))
      pair.forEach((s,i)=>{if(s?.date)period.add(new Option('By '+(i?'B':'A')+' · '+eventDate(s.date),'|'+s.date))})
      if(dates.length===2&&dates[0]!==dates[1])period.add(new Option('Between concerts',dates.join('|')))
      if(artist)renderList()
    }
    renderMatches()
  }
}
