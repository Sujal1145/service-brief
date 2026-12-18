import React, {useEffect, useState} from 'react'
import {createRoot} from 'react-dom/client'
import './style.css'

const number = n => n.toLocaleString('en-US')
const money = n => n == null ? 'Unavailable' : n.toLocaleString('en-US', {style:'currency', currency:'USD'})
const rate = n => n == null ? 'Unavailable' : n.toFixed(3) + '%'
const date = iso => new Date(iso+'T00:00:00Z').toLocaleDateString('en-US', {month:'short',day:'numeric',timeZone:'UTC'})

function Trend({rows,from,to}) {
  const days = new Map()
  for (const r of rows) {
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
  if (points.length < 2) return null
  const peak = Math.max(...points.map(p=>p.value ?? 0))
  return <div className="trend" role="img" aria-label={'Daily error rates. '+points.map(p=>date(p.iso)+' '+rate(p.value)).join(', ')}>
    {points.map(({iso,value})=><div key={iso} title={date(iso)+' · '+rate(value)}>
      {value != null && <b style={{height:(peak ? 100*value/peak : 0)+'%'}}/>}
    </div>)}
  </div>
}

function Metrics({totals:t, rows, from, to}) {
  return <section className="metrics" aria-label="Key metrics">
    <article><span>Total requests</span><strong>{number(t.requests)}</strong>{rows.length} daily observations</article>
    <article><span>Error rate</span><strong>{rate(t.errorRate)}</strong>{number(t.errors)} failed requests
      <Trend rows={rows} from={from} to={to}/></article>
    <article><span>Recorded spend (USD)</span><strong>{money(t.spend)}</strong>
      {t.missingCosts ? <em>Excludes {t.missingCosts} invalid or missing cost</em> : 'All costs recorded'}</article>
  </section>
}

function Attention({result,select}) {
  const {status,service,previous,latest,changePoints} = result
  if (status !== 'increase') return <section className="panel insight">
    <h2>Weekly comparison</h2>
    {status === 'insufficient' ? 'Insufficient data. Two complete seven-day windows with traffic are required.'
      : 'No eligible service increased by 0.10 percentage points or more.'}
  </section>
  return <section className="panel insight warning">
    <h2>Needs attention</h2>
    <button className="link" onClick={()=>select(service)}>{service}</button>
    <span>Error rate rose <em>+{changePoints.toFixed(3)} percentage points</em></span>
    <span>{date(previous.from)}–{date(previous.to)} · <b>{rate(previous.rate)}</b></span>
    <span>→ {date(latest.from)}–{date(latest.to)} · <b>{rate(latest.rate)}</b></span>
  </section>
}

function Summary({services, select}) {
  const max = services[0].totals.errors
  return <section className="panel">
    <header><h2>Service summary</h2><span>Most errors first</span></header>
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
  return <details className="panel">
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

function App() {
  const [filters,setFilters] = useState({})
  const [data,setData] = useState(null)
  const [error,setError] = useState('')
  const [loading,setLoading] = useState(true)
  const meta = data?.metadata
  function select(service) { setFilters({...filters, service}) }
  useEffect(()=>{
    const controller = new AbortController()
    setLoading(true)
    setError('')
    const query = new URLSearchParams(Object.entries(filters).filter(([,v])=>v))
    async function load() {
      try {
        const response = await fetch('/api/usage?'+query,{signal:controller.signal})
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Unable to load usage.')
        if (!controller.signal.aborted) setData(result)
      } catch(e) {
        if (!controller.signal.aborted) setError(e.message || 'Unable to load usage.')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    load()
    return ()=>controller.abort()
  },[filters])

  return <main>
    <header className="top"><div className="brand"><svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="currentColor"/><path d="M5 17h6l3-9 5 16 3-7h5" stroke="white" fill="none" strokeWidth="2" strokeLinejoin="round"/></svg>Operations</div>
    {meta && <span>Snapshot through {date(meta.maxDate)}, {meta.maxDate.slice(0,4)}</span>}</header>
    <div className="controls"><h1>Service overview</h1>
      {meta && <><label>Service<select value={filters.service || ''} onChange={e=>select(e.target.value)}>
        <option value="">All services</option>{meta.services.map(s=><option key={s}>{s}</option>)}</select></label>
        <label>From<input type="date" min={meta.minDate} max={filters.to || meta.maxDate}
          value={filters.from || meta.minDate} onChange={e=>setFilters({...filters,from:e.target.value})}/></label>
        <label>To<input type="date" min={filters.from || meta.minDate} max={meta.maxDate}
          value={filters.to || meta.maxDate} onChange={e=>setFilters({...filters,to:e.target.value})}/></label>
        <button onClick={()=>setFilters({})}>Reset</button></>}
    </div>
    {loading ? <p role="status">Loading usage…</p> : error ? <p role="alert">{error} <button onClick={()=>setFilters({...filters})}>Retry</button></p>
      : !data.observations.length ? <p role="status">No observations match these filters.</p>
      : <><Metrics totals={data.totals} rows={data.observations} from={filters.from || meta.minDate} to={filters.to || meta.maxDate}/>
        <Attention result={data.attention} select={select}/>
        <Summary services={data.services} select={select}/>
        <Details {...data}/></>}
  </main>
}
createRoot(document.getElementById('root')).render(<App/>)
