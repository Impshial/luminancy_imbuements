import {randomBytes,createHash} from 'node:crypto'
const key=randomBytes(32).toString('hex')
console.log('Server variable (save once)\nCATALOG_LINK_SHA256='+createHash('sha256').update(key).digest('hex'))
console.log('\nPrivate bookmark (store securely, replace the hostname for Vercel)\nhttp://localhost:3000/#key='+key)
