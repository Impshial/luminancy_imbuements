import defaults from './cost-defaults.js'

export const codes = [...'ROYGCBV']
export const names = ['Red','Orange','Yellow','Green','Cyan','Blue','Violet']
export const domains = ['Force','Heat','Radiance','Life','Cohesion','Space','Essence']
export const hues = ['#FF465E','#FF912D','#FFE158','#50F298','#26E8FF','#4084FF','#BF75FF']
export const validAmount = value => value === null || (Number.isInteger(value) && value >= 0 && value <= 2147483647)
export function parseAmount(text) {
  if (text === '') return null
  if (!/^\d+$/.test(text) || !validAmount(Number(text))) throw Error('Enter a whole number from 0 to 2,147,483,647 or leave blank.')
  return Number(text)
}
export function effectiveCost(idea, choice) {
  const seed = Object.hasOwn(defaults,idea.id) ? defaults[idea.id] : null
  return Object.fromEntries(codes.map(c => [c, Object.hasOwn(choice?.cost ?? {}, c) ? choice.cost[c] :
    seed ? seed[c] ?? 0 : idea.c?.includes(c) ? null : 0]))
}
export function costText(cost) {
  const active = codes.filter(c => cost[c] !== 0)
  if (!active.length) return 'Spectra undecided'
  const total = active.reduce((sum,c) => sum + (cost[c] ?? 0),0)
  return active.map(c => names[codes.indexOf(c)]+' '+(cost[c] === null ? 'SU unset' : cost[c]+' SU')).join(' · ') +
    ' | '+(active.some(c => cost[c] === null) ? 'Subtotal ' : 'Total ')+total+' SU'
}
export function costEditor(container, profile, change, flush) {
  const fields = document.createElement('div')
  fields.className = 'cost-fields'
  const summary = document.createElement('span')
  summary.className = 'cost-summary'
  function updateSummary() {
    summary.replaceChildren()
    codes.forEach((c,i) => {
      if (profile[c] === 0) return
      const tag = document.createElement('span'), dot = document.createElement('i')
      tag.className='tag'; dot.className='dot'; dot.style.backgroundColor=hues[i]
      tag.append(dot, names[i]+' '+(profile[c] === null ? 'SU unset' : profile[c]+' SU'))
      summary.append(tag)
    })
    const label=costText(profile).split(' | ').pop()
    summary.append(document.createTextNode(label))
  }
  codes.forEach((c,i) => {
    const row=document.createElement('label'), toggle=document.createElement('input'), amount=document.createElement('input')
    const name=names[i]
    toggle.type='checkbox'; toggle.checked=profile[c]!==0; toggle.setAttribute('aria-label','Require '+name)
    amount.type='text'; amount.inputMode='numeric'; amount.setAttribute('aria-label',name+' SU')
    amount.value=profile[c] || ''; amount.placeholder=profile[c]===0 ? 'Unused' : 'SU unset'
    function apply(n) {
      profile[c]=n; toggle.checked=n!==0; amount.placeholder=n===0?'Unused':'SU unset'
      amount.setCustomValidity(''); change(c,n); updateSummary()
    }
    toggle.onchange=()=>{amount.value='';apply(toggle.checked?null:0)}
    amount.oninput=()=>{
      try { apply(amount.value===''&&!toggle.checked?0:parseAmount(amount.value)) }
      catch(err){amount.setCustomValidity(err.message);amount.reportValidity()}
    }
    amount.onblur=()=>{if(amount.checkValidity())flush?.()}
    amount.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(amount.reportValidity())amount.blur()}}
    row.append(toggle,name,amount);fields.append(row)
  })
  container.replaceChildren(fields); updateSummary()
  return summary
}
