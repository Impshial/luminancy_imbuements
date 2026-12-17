import {sampleCatalog} from './sample-catalog.js'
const catalog=sampleCatalog(fetch,state=>catalogChanged(state))
document.getElementById('refreshCatalog').onclick=()=>catalog.refresh()
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')catalog.refresh()})
window.addEventListener('pageshow',event=>{if(event.persisted)catalog.refresh()})
catalog.refresh()
