import {albumPreset,phishRequest,phishShow} from './catalogue.mjs'
import {installAlbums} from './albums.mjs'
import {config} from './config.mjs'
import {archiveID,archiveShow,catalogueQuery,compare,concertShow,eventDate,extractTracks,manual,movements,cleanNumber,setlistLink} from './model.mjs'

const $=id=>document.getElementById(id)
const cards=['A','B']
const button=(text,fn)=>{
  const b=node('button',text)
  b.type='button'
  b.onclick=fn
  return b
}
function node(tag,text='',cls='') {
  const el=document.createElement(tag)
  el.textContent=text
  if(cls) el.className=cls
  return el
}
function link(href,label) {
  const a=node('a',label)
  a.href=href
  a.target='_blank'
  a.rel='noopener noreferrer'
  return a
}
function pressed(root,attr,value) {
  for(const button of $(root).querySelectorAll('button')) button.setAttribute('aria-pressed',button.dataset[attr]===value)
}
const endpoint='https://coolcode-visitor-api.jeffdyer.workers.dev/api/setlistatlas/search'
const source='https://www.setlist.fm/'
let pair=[null,null], tab='archive', view='all', selected='', results=[], pager, loading=false, placeRevision=0
const notice=msg=>$('status').textContent=msg
const year=$('year'), form=$('search')
const more=()=>tab==='concerts'
$('clearSearch').onclick=()=>{
  form.reset()
  resetPlace()
  $('browse').hidden=true
  notice('Start with any artist, city, venue or date.')
  $('artist').focus()
}
const submitted=new Map()

async function get(url,options={}) {
  const response=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(26000),...options})
  if(!response.ok) {
    if(response.status===429) throw new Error('Please wait '+(response.headers.get('Retry-After')||'a few')+' seconds before trying again.')
    throw new Error('Search unavailable ('+response.status+'). Please try again or use another source.')
  }
  return response.json()
}
function resetPlace() {
  placeRevision++
  $('placeBox').hidden=true
  $('place').replaceChildren()
  $('placeNote').textContent=''
}
$('city').oninput=resetPlace
form.elements.countryCode.oninput=resetPlace
$('resolve').onclick=async()=>{
  const name=$('city').value.trim()
  resetPlace()
  const revision=placeRevision
  if(name.length<2) { $('placeNote').textContent='Enter a city above first.';return }
  const q=new URLSearchParams({name,count:config.cityCount,language:'en'})
  const country=form.elements.countryCode.value.trim().toUpperCase()
  if(country) q.set('countryCode',country)
  $('placeNote').textContent='Looking up places…'
  try{
    const data=await get('https://geocoding-api.open-meteo.com/v1/search?'+q)
    if(revision!==placeRevision) return
    const places=(data.results||[]).filter(p=>p.id && p.name)
    if(!places.length) { $('placeNote').textContent='No matching places. Try the local spelling.';return }
    $('place').append(new Option('Use city name only',''))
    for(const p of places) $('place').append(new Option([p.name,p.admin1,p.country_code].filter(Boolean).join(', '),p.id))
    $('placeBox').hidden=false
    $('placeNote').textContent='Select a match to search by GeoNames ID.'
    $('place').focus()
  }catch{if(revision===placeRevision) $('placeNote').textContent='Place lookup unavailable. You can still search by name.'}
}
function fill([label,artist,city,date]) {
  form.reset()
  resetPlace()
  $('artist').value=artist
  $('city').value=city
  year.value=date
  notice('Ready for '+label+'. Change any field or search now.')
}
function switchTo(which) {
  if(loading) return
  if(tab==='archive'||more()) submitted.set(tab,Object.fromEntries(new FormData(form)))
  tab=which
  pressed('tabs','tab',tab)
  $('paste').hidden=tab!=='paste'
  $('live').hidden=tab==='paste'
  form.hidden=tab==='phish'
  $('tourSearch').hidden=tab!=='phish'
  document.querySelector('.pages').hidden=tab==='phish'
  $('browse').hidden=true
  results=[]; pager=null
  if(tab==='paste') return
  if(tab==='phish'){
    $('service').replaceChildren('The year and each selected show date go to ',link('https://phish.in/','Phish.in'),'.')
    notice('Choose a year, then select two recordings. You can change years between picks.')
    return
  }
  $('specific').hidden=!more()
  for(const input of $('specific').querySelectorAll('input')) input.disabled=!more()
  $('filters').open=false
  $('filters').querySelector('summary').textContent=more()?'Tour, venue, country or exact date':'Venue or exact date'
  $('service').replaceChildren(more()?'Search fields go through CoolCode to ':'Search fields and selected recording IDs go to ',
    more()?link(source,'setlist.fm'):link('https://archive.org/details/etree','Internet Archive'),'.')
  $('go').textContent=more()?'Search concerts':'Search recordings'
  const choices=config[tab]
  $('presets').replaceChildren(...choices.map(row=>button(row[0],()=>fill(row))))
  fill(choices[0])
  const saved=submitted.get(tab)
  if(saved && Object.values(saved).some(Boolean)) for(const [k,v] of Object.entries(saved)) form.elements[k].value=v
  $('filters').open=!!(saved?.venueName || saved?.tourName || saved?.countryCode || saved?.date)
  notice('Choose two shows, even from different searches.')
}
$('tabs').onclick=e=>{
  const target=e.target.dataset.tab
  if(target && target!==tab){
    switchTo(target)
    if(target==='phish'||location.hash==='#phish') history.replaceState(null,'',target==='phish'?'#phish':'#shows-view')
  }
}
$('tourYear').value=config.tourYears[0]||''
$('tourYears').replaceChildren(...config.tourYears.map(y=>button(y,()=>{$('tourYear').value=y})))
$('tourPair').textContent='Try '+config.tourPair.map(eventDate).join(' & ')
async function phishTracks(date){
  const data=await get(phishRequest(date))
  const show=phishShow(data,new Date().toISOString(),date)
  if(!show.tracks.length) throw new Error('No named tracks.')
  return show
}
$('tourPair').onclick=async ()=>{
  if(loading)return
  busy(true)
  notice('Reading two shows from Phish.in…')
  try{
    const [a,b]=config.tourPair
    const next=[await phishTracks(a),await phishTracks(b)]
    pair=next
    resetPair()
    notice('Both dates selected. Choose another year or try Album timeline.')
    reveal()
  }catch{notice('Could not load both recordings. Your comparison is unchanged.')}
  finally{busy(false)}
}
$('tourSearch').onsubmit=async e=>{
  e.preventDefault()
  if(loading)return
  const y=$('tourYear').value
  busy(true)
  notice('Looking for Phish concerts…')
  $('browse').hidden=true
  try {
    const data=await get(phishRequest(y))
    const now=new Date().toISOString()
    results=data.shows.filter(s=>s.date?.startsWith(y+'-')).map(s=>phishShow(s,now))
    if(!results.length){notice('No recordings listed for this year. Try another year.');return}
    $('filter').value=''
    $('browse').hidden=false
    showResults()
    notice(results.length+' of '+data.total_entries+' shows in '+y+' · '+stamp(now)+'. Filter by date, city, tour or venue.')
  }catch{notice('Phish.in is unavailable for this year. Try a different year or another source.')}
  finally{busy(false)}
}

function readQuery(){
  const q=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]).filter(([,v])=>v))
  if(q.date) delete q.year
  if(more()) {
    if(q.countryCode) q.countryCode=q.countryCode.toUpperCase()
    if(q.date) q.date=q.date.split('-').reverse().join('-')
    if($('place').value) {q.cityId=$('place').value;delete q.cityName}
  }
  return q
}
function busy(state) {
  loading=state
  for(const b of document.querySelectorAll('#go,#clearSearch,#tourSearch button,#tourYear,#tabs button,#presets button,#results button,#examples,#swap,#prev,#next')) b.disabled=state||b.dataset.blocked==='true'
  $('live').setAttribute('aria-busy',state)
}
const stamp=date=>date?.replace('T',' ').slice(0,16)+' UTC'
async function search(q,p=1) {
  if(loading) return
  if(!Object.keys(q).length) return notice('Enter an artist, venue, city or date.')
  busy(true)
  notice('Looking for shows…')
  $('browse').hidden=true
  try{
    const reply=more()?await get(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...q,p:String(p)})}):
      await get(catalogueQuery(q,p,config.archivePageSize))
    const at=reply.fetched_at||new Date().toISOString()
    const data=more()?reply.data:reply.response
    const total=more()?data.total:data.numFound
    const size=more()?data.itemsPerPage:config.archivePageSize
    results=more()?data.setlist.map(r=>concertShow(r,at)):data.docs.filter(d=>archiveID(d.identifier)).map(r=>archiveShow(r,[],at))
    if(!results.length) {notice('No matches here. Try fewer filters or another source.');return}
    pager={p,q,pages:Math.ceil(total/size)}
    $('filter').value=''
    $('browse').hidden=false
    $('page').textContent=p+' / '+pager.pages
    $('prev').dataset.blocked=String(p<=1)
    $('next').dataset.blocked=String(p>=pager.pages)
    notice(total.toLocaleString('en-CA')+' '+(more()?'concerts':'recordings')+' · '+stamp(at)+'. Choose A or B to replace that side.')
    showResults()
  }catch(e){
    notice(e.name==='Error'?e.message:'The service did not respond. Try fewer filters or another source.')
    if(more()) $('status').append(' ',link(source,'Browse setlist.fm'))
  }finally{busy(false)}
}
form.onsubmit=e=>{e.preventDefault();search(readQuery())}
$('prev').onclick=()=>search(pager.q,pager.p-1)
$('next').onclick=()=>search(pager.q,pager.p+1)
$('filter').oninput=showResults

function credit(show) {
  const credit=node('span','','credit')
  if(show.source==='phish') credit.append(link(show.url,'Phish.in'))
  else if(show.source==='archive') credit.append(link(show.url,'Internet Archive'))
  else if(show.source==='concerts') {
    credit.append(link(show.url,'Setlist on setlist.fm'))
    if(show.artistURL) credit.append(' · ',link(setlistLink(show.artistURL),'Artist'))
    if(show.venueURL) credit.append(' · ',link(setlistLink(show.venueURL),'Venue'))
  } else credit.textContent='Pasted here'
  return credit
}
const caption=s=>[s.city,s.venue,s.tour].filter(Boolean).join(' · ')
const dateArtist=s=>[eventDate(s.date),s.artist].filter(Boolean).join(' · ')
function showResults() {
  const box=$('results')
  box.replaceChildren()
  const term=$('filter').value.trim().toLowerCase()
  for(const show of results){
    if(!(caption(show)+' '+dateArtist(show)+' '+show.date).toLowerCase().includes(term)) continue
    const row=node('article')
    row.append(node('strong',dateArtist(show)),node('p',caption(show)),credit(show))
    const actions=node('div','','buttons')
    if(!more()||show.tracks.length) cards.forEach((letter,i)=>{
      const b=button('Use '+letter,()=>pick(i,show))
      b.setAttribute('aria-label','Use '+letter+' · '+dateArtist(show))
      b.dataset.side=letter
      b.disabled=loading
      actions.append(b)
    })
    actions.append(node('small',more()?(show.tracks.length?show.tracks.length+' titles':'No titles yet'):show.source==='phish'?'Phish.in':show.id))
    row.append(actions)
    box.append(row)
  }
  if(!box.childElementCount) box.append(node('p','No matches on this page.'))
  box.scrollTop=0
}
async function pick(side,show) {
  if(loading) return
  if($('examples').value==='custom' && pair[1-side]?.url===show.url) return notice('That show is already on the other side. Pick another one.')
  busy(true)
  try{
    if(show.source==='phish') {
      notice('Reading Phish.in track titles…')
      show=await phishTracks(show.date)
    }
    if(show.source==='archive') {
      notice('Reading track titles…')
      const m=await get('https://archive.org/metadata/'+show.id)
      const titles=extractTracks(m)
      if(!titles.length) return notice('No named tracks for this recording. Try another version or use Paste.')
      show={...show,tracks:titles.map(name=>({name})),fetched:new Date().toISOString()}
    }
    if($('examples').value!=='custom') pair=[null,null]
    pair[side]=show
    resetPair()
    notice(cards[side]+' selected. '+(pair[1-side]?'Choose another show to change the pair.':'Choose a show for '+cards[1-side]+'.'))
    if(pair[1-side]) reveal()
  }catch{notice('Could not load those tracks. Your selection is unchanged. Try another recording.')}
  finally{busy(false)}
}
function reveal() {
  if($('showDesk').hidden)return
  $('compare').focus({preventScroll:true})
  $('compare').scrollIntoView({block:'start'})
}
$('paste').onsubmit=e=>{
  e.preventDefault()
  try{
    pair=cards.map(letter=>manual($('title'+letter).value,$('songs'+letter).value))
    $('pasteStatus').textContent=''
    resetPair()
    reveal()
  }catch(error){$('pasteStatus').textContent=error.message}
}
function showPair() {
  $('shows').replaceChildren(...cards.map((letter,i)=>{
    const s=pair[i], box=node('article','','ticket')
    box.dataset.side=letter
    box.append(node('strong',letter,'letter'))
    if(!s){box.append(node('p','Choose '+letter+' from any search.'));return box}
    box.append(node('h3',s.city||s.artist))
    if(s.city) box.append(node('strong',s.artist))
    if(s.date) box.append(node('time',eventDate(s.date)))
    if(s.venue) box.append(node('span',s.venue))
    if(s.tour) box.append(node('span',s.tour))
    box.append(credit(s))
    if(s.fetched) box.append(node('small','Retrieved '+stamp(s.fetched)))
    return box
  }))
  const dates=pair.map(s=>Date.parse(s?.date))
  const gap=Math.round(Math.abs(dates[1]-dates[0])/86400000)
  const caption=$('examples').value!=='custom'?'Recorded shows · Live Music Archive':pair.every(Boolean)?'Your comparison':'Pick a second show'
  $('context').textContent=caption+(Number.isFinite(gap)?' · '+(gap===0?'Same date':gap+' day'+(gap===1?'':'s')+' apart'):'')
  if($('examples').value!=='custom') {
    const [first,second]=pair.map(s=>s.id)
    const url='#pair='+first+','+second
    const anchor=node('a','Link to this pair')
    anchor.href=url
    $('context').append(' · ',anchor)
  }
  if(!$('albumDesk').hidden) updateAlbums()
  $('tapeBox').hidden=!pair.some(s=>s?.tracks.some(t=>t.tape))
}
function resetPair(choice='custom') {
  $('examples').value=choice
  view='all';selected='';$('song').value='';$('tape').checked=false
  showPair()
  draw()
}
$('swap').onclick=()=>{pair.reverse();showPair();draw()}
function artist(ref) {
  return ref.url?link(setlistLink(ref.url),ref.name):node('span',ref.name)
}
function draw() {
  const stats=compare(pair,{tapes:$('tape').checked})
  const both=stats.lists.every(list=>list.length)
  const shared=new Set(stats.common)
  const moved=movements(stats.lists)
  const shifted=new Set(moved.map(m=>m.key))
  const encore=stats.lists.some(list=>list.some(t=>t.encore))
  const score=$('score')
  score.replaceChildren()
  if(both) {
    const bar=node('div','','bar')
    const counts=[stats.exclusive[0],shared.size,stats.exclusive[1]]
    counts.forEach(k=>{const s=node('i');s.style.flexGrow=k;bar.append(s)})
    bar.setAttribute('aria-hidden','true')
    const text=node('div','','labels')
    text.append(node('b',counts[0]+' only A'),node('b',counts[1]+' shared'),node('b',counts[2]+' only B'))
    score.append(node('strong',stats.percent+'% overlap'),node('span',shared.size+' of '+stats.union+' distinct titles'),bar,text)
  } else score.append(node('p',pair.every(Boolean)?'No live titles on one side. Try including taped music.':'Two shows with titles are needed to measure overlap.'))
  if(moved.length) {
    const m=moved[0]
    const label=pair[0].source==='archive'?cleanNumber(m.name):m.name
    const jump=button(label+' moved from A #'+m.from+' to B #'+m.to,()=>{
      $('song').value=''
      view='moved'
      selected=m.key
      draw()
      $('tracks').scrollIntoView({block:'nearest'})
    })
    jump.className='spotlight'
    score.append(jump)
  }
  if(!encore && view==='encore') view='all'
  $('modes').querySelector('[data-view="encore"]').hidden=!encore
  pressed('modes','view',view)
  const filter=$('song').value.toLowerCase().trim()
  const allRows=[]
  const sides=stats.lists.map((list,i)=>{
    const column=node('div','','column')
    column.dataset.side=cards[i]
    const matches=list.filter(t=>(view==='all'||view==='encore' && t.encore||view==='moved' && shifted.has(t.key)||view==='shared' && shared.has(t.key)||view==='unique' && !shared.has(t.key)) &&
      t.name.toLowerCase().includes(filter))
    column.append(node('h4',cards[i]+' · '+matches.length+(matches.length===1?' track':' tracks')))
    for(const t of matches) {
      const row=node('div','','row')
      const pick=button('',()=>select(selected===t.key?'':t.key))
      pick.append(node('span',String(t.position).padStart(2,'0'),'index'),node('span',pair[i].source==='archive'?cleanNumber(t.name):t.name))
      if(shared.has(t.key)) {
        pick.classList.add('same')
        const to=stats.lists[1-i].filter(r=>r.key===t.key).map(r=>r.position)
        pick.append(node('small','→ '+cards[1-i]+to.join(', '),'match'))
      }
      const note=[t.part,t.encore&&t.encore!==true?'Encore '+t.encore:'',t.tape?'Tape':''].filter(Boolean)
      if(note.length) pick.append(node('small',note.join(' · '),'trackNote'))
      row.append(pick)
      if(t.cover) row.append('Cover of ',artist(t.cover))
      if(t.with) row.append(' With ',artist(t.with))
      allRows.push({pick,t})
      column.append(row)
    }
    if(!matches.length) column.append(node('p',pair[i]?'No matching tracks.':'Waiting for show '+cards[i]+'.','small'))
    return column
  })
  $('tracks').replaceChildren(...sides)
  function select(key) {
    selected=key
    for(const {pick,t} of allRows) pick.setAttribute('aria-pressed',key===t.key)
    const chosen=allRows.find(r=>r.t.key===key)
    const positions=stats.lists.map((list,i)=>{
      const pos=list.filter(t=>t.key===key).map(t=>t.position)
      return cards[i]+(pos.length?' #'+pos.join(', #'):' —')
    })
    $('hint').textContent=chosen?[chosen.t.name,...positions].join(' · '):
      'Select a title to see its positions. Arrows point to matches in the other show.'
  }
  select(selected)
  $('sourceLine').replaceChildren()
  pair.forEach((s,i)=>{if(s?.url) $('sourceLine').append(link(s.url,cards[i]+' · '+(s.source==='concerts'?'setlist.fm':s.source==='phish'?'Phish.in':'Internet Archive')),'  ')})
}
$('modes').onclick=e=>{if(e.target.dataset.view){view=e.target.dataset.view;selected='';draw()}}
$('song').oninput=()=>{selected='';draw()}
$('tape').onchange=draw
const updateAlbums=installAlbums({$,node,button,link,get,stamp,credit,getPair:()=>pair})
function viewFromHash(){
  const incoming=albumPreset(location.hash)
  const albums=location.hash==='#albums' || !!incoming
  if(incoming){
    $('artistName').value=incoming.artist
    $('store').value=incoming.store || config.catalogueStore
    $('catalogueNote').textContent='Choose Find artists to search the store, then check the artist name and ID.'
  }
  $('albumDesk').hidden=!albums
  $('showDesk').hidden=albums
  for(const id of ['albumView','showView']){
    if((id==='albumView')===albums) $(id).setAttribute('aria-current','page')
    else $(id).removeAttribute('aria-current')
  }
  if(albums) updateAlbums()
  if(location.hash==='#phish' && tab!=='phish') switchTo('phish')
}
switchTo('archive')
window.addEventListener('hashchange',()=>{
  viewFromHash()
  if(albumPreset(location.hash) || ['#albums','#shows-view','#phish'].includes(location.hash)){
    document.querySelector('.views').scrollIntoView({block:'start'})
  }
})
viewFromHash()
async function start(){
  const rows=await get('./opening.json')
  const byID=new Map(rows.map(({meta,tracks})=>[meta.identifier,archiveShow(meta,tracks)]))
  const select=$('examples')
  for(const [i,[label]] of config.pairs.entries()) select.add(new Option(label,String(i)))
  const custom=new Option('Your own pair','custom')
  custom.disabled=true
  select.add(custom)
  select.onchange=()=>{
    const [,a,b]=config.pairs[select.value]
    pair=[byID.get(a),byID.get(b)]
    resetPair(select.value)
  }
  const readLink=()=>{
    if(!location.hash.startsWith('#pair='))return false
    const [a,b]=location.hash.replace(/^#pair=/,'').split(',')
    const index=config.pairs.findIndex(([,l,r])=>l===a&&r===b||l===b&&r===a)
    if(index<0) return false
    pair=[byID.get(a),byID.get(b)]
    resetPair(String(index))
    return true
  }
  window.addEventListener('hashchange',readLink)
  if(!pair.some(Boolean) && !readLink()) select.onchange()
}
start().catch(()=>{$('context').textContent='Example recordings unavailable. Search or paste two shows.'})
