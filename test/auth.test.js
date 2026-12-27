import { test, before, after, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import authRoutes from '../routers/authRoutes.js'
import protectRoute from '../middleware/auth.middleware.js'
import User from '../models/User.js'

const id = '507f1f77bcf86cd799439011'
const secret = 'local-test-only-not-a-deployed-key'
const account = { _id: id, email: 'reader@example.invalid', username: 'reader', profileImage: '' }
const password = 'fictional-password'
const otherPassword = 'not-the-password'
let server, base
before(async () => {
  process.env.JWT_SECRET = secret
  const app = express()
  app.use(express.json())
  app.use('/api/auth', authRoutes)
  app.get('/protected', protectRoute, (_req, res) => res.json({ ok: true }))
  server = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  base = 'http://127.0.0.1:' + server.address().port
})
after(async () => {
  await new Promise(resolve => server.close(resolve))
  delete process.env.JWT_SECRET
})
afterEach(() => { mock.restoreAll(); process.env.JWT_SECRET = secret })

function token(payload = { userId: id }, opts = {}, signingKey = secret) {
  return jwt.sign(payload, signingKey, { expiresIn: '1h', ...opts })
}
async function protectedRequest(header) {
  const r = await fetch(base + '/protected', { headers: header === undefined ? {} : { Authorization: header } })
  return { status: r.status, data: await r.json() }
}
async function authRequest(path, body) {
  const r = await fetch(base + '/api/auth/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return { status: r.status, data: await r.json() }
}
function lookup(result) {
  return mock.method(User, 'findById', () => ({ select: async (fields) => {
    assert.equal(fields, '-password')
    if (result instanceof Error) throw result
    return result
  } }))
}
function noInternalDetail(response) {
  assert.equal(Object.hasOwn(response.data, 'error'), false)
  assert.equal(JSON.stringify(response.data).includes('private-database-detail'), false)
}

test('missing or malformed Authorization produces 401 without a database query', async () => {
  const db = lookup(account)
  for (const header of [undefined, 'Bearer', 'Basic abc', 'Bearer abc def', token()]) {
    const response = await protectedRequest(header)
    assert.equal(response.status, 401)
    noInternalDetail(response)
  }
  assert.equal(db.mock.callCount(), 0)
})

test('invalid signature, expiration, alternate algorithm and malformed claims produce 401', async () => {
  const db = lookup(account)
  for (const t of [token({userId:id},{},'different-test-key'), token({userId:id},{expiresIn:-1}), token({userId:id},{algorithm:'HS384'}), token({}), token({userId:'bad'}), token({userId:{$ne:null}})]) {
    const response = await protectedRequest('Bearer ' + t)
    assert.equal(response.status, 401)
    noInternalDetail(response)
  }
  assert.equal(db.mock.callCount(), 0)
})

test('valid bearer token retains the existing authenticated path; scheme is case insensitive', async () => {
  const db = lookup(account)
  for (const scheme of ['Bearer ', 'bearer ']) {
    assert.deepEqual(await protectedRequest(scheme + token()), { status: 200, data: { ok: true } })
  }
  assert.equal(db.mock.callCount(), 2)
})

test('deleted account returns 401 without an internal error', async () => {
  lookup(null)
  const response = await protectedRequest('Bearer ' + token())
  assert.equal(response.status, 401)
  noInternalDetail(response)
})

test('unexpected database failure returns a generic 500 response', async () => {
  lookup(new Error('private-database-detail'))
  const response = await protectedRequest('Bearer ' + token())
  assert.equal(response.status, 500)
  noInternalDetail(response)
})

test('missing server key fails closed without querying MongoDB', async () => {
  const signed = token()
  const db = lookup(account)
  delete process.env.JWT_SECRET
  const response = await protectedRequest('Bearer ' + signed)
  assert.equal(response.status, 503)
  noInternalDetail(response)
  assert.equal(db.mock.callCount(), 0)
})

test('login rejects malformed object credentials before database access', async () => {
  const db = mock.method(User,'findOne',async()=>account)
  for (const body of [{email:{$ne:null},password},{email:account.email,password:{$ne:null}},{email:' ',password},{email:account.email,password:''},{},[]]) {
    const response = await authRequest('login',body)
    assert.equal(response.status,400)
    noInternalDetail(response)
  }
  assert.equal(db.mock.callCount(),0)
})

test('unknown account and wrong password return one generic 401 result', async () => {
  const hash = await bcrypt.hash(otherPassword, 4)
  const db=mock.method(User,'findOne',async ({email})=>email===account.email?{...account,comparePassword:async (value)=>bcrypt.compare(value,hash)}:null)
  const unknown=await authRequest('login',{email:'unknown@example.invalid',password})
  const wrong=await authRequest('login',{email:account.email,password})
  assert.equal(unknown.status,401)
  assert.deepEqual(unknown,wrong)
  noInternalDetail(unknown)
  assert.equal(db.mock.callCount(),2)
})

test('successful login preserves response shape and signs an HS256 expiring user token', async () => {
  const db=mock.method(User,'findOne',async ({email})=>{
    assert.equal(email,account.email)
    return {...account,comparePassword:async (value)=>value===password}
  })
  const response=await authRequest('login',{email:account.email,password})
  assert.equal(response.status,200)
  assert.equal(response.data.user.id,id)
  assert.equal(response.data.user.email,account.email)
  assert.equal(Object.hasOwn(response.data.user,'password'),false)
  const claims=jwt.verify(response.data.token,secret,{algorithms:['HS256']})
  assert.equal(claims.userId,id)
  assert.ok(claims.exp>claims.iat)
  assert.equal(db.mock.callCount(),1)
})

test('login database failure is generic and does not disclose internal error', async () => {
  mock.method(User,'findOne',async()=>{throw new Error('private-database-detail')})
  const response=await authRequest('login',{email:account.email,password})
  assert.equal(response.status,500)
  noInternalDetail(response)
})

test('registration rejects malformed credential types before MongoDB lookup', async () => {
  const db=mock.method(User,'findOne',async()=>null)
  for(const body of [{username:{},email:account.email,password},{username:'reader',email:{$ne:null},password},{username:'reader',email:account.email,password:{}},{},[]]){
    const response=await authRequest('register',body)
    assert.equal(response.status,400)
    noInternalDetail(response)
  }
  assert.equal(db.mock.callCount(),0)
})

test('valid registration signs expected token and does not return the password', async () => {
  mock.method(User,'findOne',async()=>null)
  const save=mock.method(User.prototype,'save',async function () { return this })
  const response=await authRequest('register',{username:'reader & friend',email:account.email,password})
  assert.equal(response.status,201)
  assert.equal(response.data.user.email,account.email)
  assert.equal(Object.hasOwn(response.data.user,'password'),false)
  assert.ok(response.data.user.profileImage.includes('reader%20%26%20friend'))
  assert.equal(jwt.verify(response.data.token,secret,{algorithms:['HS256']}).userId,response.data.user._id)
  assert.equal(save.mock.callCount(),1)
})

test('duplicate registration race is handled without leaking the database error', async () => {
  mock.method(User,'findOne',async()=>null)
  mock.method(User.prototype,'save',async()=>{const error=new Error('private-database-detail');error.code=11000;throw error})
  const response=await authRequest('register',{username:'reader',email:account.email,password})
  assert.equal(response.status,409)
  noInternalDetail(response)
})

test('registration and login fail closed before lookup if signing configuration missing', async () => {
  const db=mock.method(User,'findOne',async()=>account)
  delete process.env.JWT_SECRET
  const body={username:'reader',email:account.email,password}
  for(const path of ['login','register']){
    const response=await authRequest(path,body)
    assert.equal(response.status,503)
    noInternalDetail(response)
  }
  assert.equal(db.mock.callCount(),0)
})
