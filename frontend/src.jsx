import React, {useEffect, useState, useRef} from 'react'
import {createRoot} from 'react-dom/client'
import './style.css'

const number = n => n.toLocaleString('en-US')
const money = n => n == null ? 'Unavailable' : n.toLocaleString('en-US', {style:'currency', currency:'USD'})
const rate = n => n == null ? 'Unavailable' : n.toFixed(3) + '%'
const date = iso => new Date(iso+'T00:00:00Z').toLocaleDateString('en-US', {month:'short',day:'numeric',timeZone:'UTC'})


function Metrics({totals:t, count}) {
  return <section className="metrics" aria-label="Period totals">
    <article><h2>Total requests</h2><strong>{number(t.requests)}</strong>{number(count)} {count===1 ? 'observation' : 'observations'}</article>
    <article><h2>Error rate</h2><strong>{rate(t.errorRate)}</strong>{number(t.errors)} failed requests</article>
    <article><h2>Recorded spend <small>USD</small></h2><strong>{money(t.spend)}</strong>
      {t.missingCosts ? <em>{t.missingCosts} invalid or missing {t.missingCosts===1 ? 'cost' : 'costs'} excluded</em> : 'All costs recorded'}</article>
  </section>
}

function Attention({result,investigate}) {
  const {status,service,previous,latest,changePoints} = result
  if (status !== 'increase') return <section className="panel insight">
    <h2>Weekly comparison</h2>
    <strong>{status === 'insufficient' ? 'Insufficient data' : 'Below threshold'}</strong>
    <p>{status === 'insufficient' ? 'Each week needs seven days of observations and a positive request total.'
      : 'No eligible service increased by 0.10 percentage points or more.'}</p>
  </section>
  return <section className="panel insight warning">
    <h2><span aria-hidden="true">△</span> Needs attention</h2>
    <strong>{service}</strong>
    <em>+{changePoints.toFixed(3)} percentage points</em>
    <div className="windows">{[previous,latest].map(w=><div key={w.from}>
      {date(w.from)} – {date(w.to)}<b>{rate(w.rate)}</b>
    </div>)}</div>
    <button className="action" onClick={()=>investigate(service)}>Investigate {service} <span aria-hidden="true">→</span></button>
  </section>
}

function Trend({rows,from,to,result,service}) {
  const [active,setActive] = useState(null)
  const subject = result.service || service
  const days = new Map()
  for (const r of rows) {
    if (subject && r.service !== subject) continue
    const day = days.get(r.date) || {requests:0,errors:0}
    day.requests += r.requests
    day.errors += r.errors
    days.set(r.date,day)
  }
  const points = []
  for (let time=Date.parse(from); time<=Date.parse(to); time+=86400000) {
    const iso = new Date(time).toISOString().slice(0,10)
    const day = days.get(iso)
    points.push({iso, value:day?.requests ? 100*day.errors/day.requests : null})
  }

  const available = points.filter(p=>p.value != null)
  const peak = Math.max(0,...available.map(p=>p.value))
  const ceiling = Math.max(0.1,Math.ceil(peak*10)/10)
  const index = active ?? points.length-1
  const current = points[index]
  function period(iso) {
    if (!result.latest) return ''
    if (iso >= result.latest.from) return 'latest'
    return iso >= result.previous.from ? 'previous' : ''
  }
  function navigate(e) {
    const next = {ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:points.length-1}[e.key]
    if (next == null) return
    e.preventDefault()
    const i = Math.max(0,Math.min(next,points.length-1))
    setActive(i)
    e.currentTarget.children[i].focus()
  }
  return <section className="panel chart" aria-label="Daily error rate">
    <header><div><h2>Daily error rate</h2><span>{subject || 'All services'}</span></div>
      <output>{date(current.iso)} · <b>{rate(current.value)}</b></output>
    </header>
    <p className="sr">{available.length} of {points.length} days have rates. {available.length > 0 && 'Peak '+rate(peak)+'.'} Use left and right arrows to inspect each day.</p>
    <div className="plot">
      <div className="axis"><span>{ceiling.toFixed(1)}%</span><span>{(ceiling/2).toFixed(2)}%</span><span>0%</span></div>
      <div className="bars" onKeyDown={navigate}>
        {points.map(({iso,value},i)=><button key={iso} className={period(iso)}
          aria-label={date(iso)+' '+rate(value)+' '+period(iso)} aria-pressed={index===i}
          tabIndex={index===i ? 0 : -1} onFocus={()=>setActive(i)} onClick={()=>setActive(i)}
          onPointerEnter={e=>{if(e.pointerType==='mouse' && !e.currentTarget.parentElement.matches(':focus-within')) setActive(i)}}>
          {value != null && <i style={{height:100*value/ceiling+'%'}}/>}
        </button>)}
      </div>
      <div className="dates">{points.map((p,i)=><span key={p.iso}>{i===0 || i===points.length-1 ? date(p.iso) : ''}</span>)}</div>
    </div>
    <div className="legend">{result.latest && <><span className="previous">Previous 7 days</span><span className="latest">Latest 7 days</span></>}
      {available.length < points.length && <span>Gaps = unavailable</span>}</div>
  </section>
}

function Health({services,selected,select}) {
  return <details className="panel health" open>
    <summary>Service health <span>Error rate by service</span></summary>
    <div className="tiles">{services.map(({service,totals})=>
      <button key={service} aria-pressed={selected===service} onClick={()=>select(service===selected ? '' : service)}>
        {service}<b>{rate(totals.errorRate)}</b>
      </button>)}</div>
  </details>
}

function Summary({services, select}) {
  const max = services[0].totals.errors
  return <section className="panel">
    <header><h2>Service comparison</h2><span>Most errors first</span></header>
    <div className="scroll" tabIndex="0" role="region" aria-label="Service summary">
      <table><thead><tr><th>Service</th><th>Requests</th><th aria-sort="descending">Errors ↓</th><th>Error rate</th><th>Spend (USD)</th></tr></thead>
      <tbody>{services.map(({service,totals:t}) => <tr key={service}>
        <th><button className="link" onClick={()=>select(service)}>{service}</button></th>
        <td>{number(t.requests)}</td><td><div className="errors"><i aria-hidden="true"><b style={{width:(max ? 100*t.errors/max : 0)+'%'}}/></i>{number(t.errors)}</div></td>
        <td>{rate(t.errorRate)}</td><td>{money(t.spend)}</td>
      </tr>)}</tbody></table>
    </div>
  </section>
}

function Details({observations,metadata}) {
  const conflict = r => metadata.conflicts.some(c => c.service===r.service && c.date===r.date && c.region===r.region)
  return <details className="panel" id="records">
    <summary>Daily observations ({observations.length})</summary>
    {observations.some(conflict) && <p><em>Matching date, service and region with different metrics. Both records count toward totals.</em></p>}
    <div className="scroll daily" tabIndex="0" role="region" aria-label="Daily observations">
      <table><thead><tr><th>Date</th><th>Service</th><th>Region</th><th>Requests</th><th>Errors</th><th>p95 (ms)</th><th>Cost (USD)</th></tr></thead>
      <tbody>{observations.map((r,i)=><tr key={i}><td>{r.date}</td><td>{r.service} {conflict(r) && <em>Conflict</em>}</td>
        <td>{r.region}</td><td>{number(r.requests)}</td><td>{number(r.errors)}</td>
        <td>{r.p95_ms ?? 'Unavailable'}</td><td>{money(r.cost_usd)}</td></tr>)}</tbody></table>
    </div>
  </details>
}


function readFilters() {
  const query = new URLSearchParams(location.search)
  return {
    service:(query.get('service') || '').trim().toLowerCase(),
    from:query.get('from') || '',
    to:query.get('to') || ''
  }
}

async function usage(filters,signal) {
  const query = new URLSearchParams(Object.entries(filters).filter(([,v])=>v))
  const response = await fetch('/api/usage?'+query,{signal})
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Unable to load usage.')
  return result
}

function App() {
  const [filters,setFilters] = useState(readFilters)
  const [data,setData] = useState(null)
  const [error,setError] = useState('')
  const [loading,setLoading] = useState(true)
  const jump = useRef(false)
  const meta = data?.metadata
  function apply(next,investigate=false) {
    jump.current = investigate
    const query = new URLSearchParams(Object.entries(next).filter(([,v])=>v))
    const url = location.pathname + (query.size ? '?'+query : '')
    if (url !== location.pathname+location.search) history.pushState(null,'',url)
    setFilters({...next})
  }
  function select(service) { apply({...filters,service}) }
  useEffect(()=>{
    function restore() { jump.current=false; setFilters(readFilters()) }
    window.addEventListener('popstate',restore)
    return ()=>window.removeEventListener('popstate',restore)
  },[])
  useEffect(()=>{
    const controller = new AbortController()
    const signal = controller.signal
    setLoading(true)
    setError('')
    async function load() {
      try {
        // Keep the tiles comparable across the same dates during a drill-down.
        const [report,overview] = await Promise.all([
          usage(filters,signal),
          filters.service ? usage({from:filters.from,to:filters.to},signal) : null
        ])
        if (!signal.aborted) setData({...report, selection:filters, overview:overview || report})
      } catch(e) {
        if (!signal.aborted) setError(e.message)
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }
    load()
    return ()=>controller.abort()
  },[filters])
  useEffect(()=>{
    if (loading || !jump.current || data?.selection !== filters) return
    jump.current=false
    const records = document.getElementById('records')
    if (records) records.open=true
    const target = document.getElementById('investigation')
    target?.focus({preventScroll:true})
    target?.scrollIntoView({block:'start'})
  },[loading,data,filters])

  const selected = data?.selection
  const from = selected?.from || meta?.minDate
  const to = selected?.to || meta?.maxDate
  const scope = selected?.service || 'All services'
  return <main>
    <header className="top">
      <h1><svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
        <path d="M2 12 18 4l16 8-16 8z" fill="currentColor"/>
        <path d="M3 19l15 7 15-7M3 26l15 7 15-7" fill="none" stroke="currentColor" strokeWidth="3"/>
      </svg>Service Brief</h1>
      {meta && <span>Historical snapshot · Through {date(meta.maxDate)}, {meta.maxDate.slice(0,4)}</span>}
    </header>
    {meta && <div className="controls panel">
      <label className="service-filter">Service
        <span className="service-picker">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
            {[1,9].flatMap(x=>[1,9].map(y=><rect key={x+'-'+y} x={x} y={y} width="5.5" height="5.5" rx="1.3"/>))}
          </svg>
          <select value={filters.service || ''} onChange={e=>select(e.target.value)}>
            <option value="">All services</option>
            {meta.services.map(s=><option key={s}>{s}</option>)}
          </select>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m4 6 4 4 4-4"/>
          </svg>
        </span>
      </label>
      <label>From<input type="date" min={meta.minDate} max={filters.to || meta.maxDate}
        value={filters.from || meta.minDate} onChange={e=>apply({...filters,from:e.target.value})}/></label>
      <label>To<input type="date" min={filters.from || meta.minDate} max={meta.maxDate}
        value={filters.to || meta.maxDate} onChange={e=>apply({...filters,to:e.target.value})}/></label>
      <button onClick={()=>apply({})}>Reset</button>
    </div>}
    {loading && <div className={data?'refresh':''} role="status">{data?'Updating results…':'Loading usage…'}</div>}
    {error && <div className="panel message" role="alert">{error}
      <button onClick={()=>apply(filters)}>Retry</button><button onClick={()=>apply({})}>Reset</button></div>}
    {data && !error && <div aria-busy={loading} className="results">
      {data.observations.length ? <>
        <Metrics totals={data.totals} count={data.observations.length}/>
        <div id="investigation" tabIndex="-1" aria-label="Investigation" role="region">
          <Attention result={data.attention} investigate={service=>apply({...filters,service},true)}/>
          <Trend key={[scope,from,to].join()} rows={data.observations} from={from} to={to}
            result={data.attention} service={selected.service}/>
        </div>
        <Details {...data}/>
      </> : <p className="panel message" role="status">No observations for {scope} in this period.</p>}
      {selected.service && <button className="back" onClick={()=>select('')}>← All services for these dates</button>}
      <Health services={meta.services.map(service=>data.overview.services.find(s=>s.service===service) || {service,totals:{}})}
        selected={selected.service} select={select}/>
      {!!data.services.length && <Summary services={data.services} select={select}/>}
    </div>}
  </main>
}
createRoot(document.getElementById('root')).render(<App/>)
