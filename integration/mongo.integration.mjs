import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'node:net'
import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import User from '../models/User.js'
import Book from '../models/Book.js'

const cwd = fileURLToPath(new URL('../', import.meta.url))
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const binary = process.env.MONGOD_BINARY
assert.ok(binary && isAbsolute(binary), 'Set MONGOD_BINARY to an absolute path to a trusted local mongod executable. The test creates its own disposable loopback database.')

async function freePort() {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = socket.address().port
  await new Promise(resolve => socket.close(resolve))
  return port
}

function start(command, args, env = process.env) {
  const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = '', failure
  child.on('error', e => { failure = e })
  // Keep bounded output for useful diagnosis if process launch fails.
  for (const stream of [child.stdout, child.stderr]) stream.on('data', data => {
    output = (output + data).slice(-30000)
  })
  return { child, output: () => output, error: () => failure }
}

async function waitFor(process, contains) {
  for (let i = 0; i < 200; i++) {
    if (process.error()) throw process.error()
    assert.equal(process.child.exitCode, null, process.output())
    assert.equal(process.child.signalCode, null, process.output())
    if (process.output().includes(contains)) return
    await pause(100)
  }
  throw new Error('Startup timeout: ' + process.output())
}

async function stop(proc) {
  if (!proc || proc.child.exitCode !== null || proc.child.signalCode !== null || proc.error()) return
  const exited = once(proc.child, 'exit')
  proc.child.kill('SIGTERM')
  const timer = setTimeout(() => proc.child.kill('SIGKILL'), 5000)
  try { await exited } finally { clearTimeout(timer) }
}

test('Mongoose 9 migration against fresh real MongoDB and actual HTTP entry point', { timeout: 90000 }, async t => {
  let mongo, api
  const dbpath = await mkdtemp(join(tmpdir(), 'book-mongo-integration-'))
  try {
    const mongoPort = await freePort()
    const appPort = await freePort()
    const database = 'book_test_' + randomUUID().replaceAll('-', '')
    const uri = 'mongodb://127.0.0.1:' + mongoPort + '/' + database + '?serverSelectionTimeoutMS=3000'
    mongo = start(binary, ['--bind_ip', '127.0.0.1', '--port', String(mongoPort), '--dbpath', dbpath, '--quiet', '--nounixsocket', '--setParameter', 'diagnosticDataCollectionEnabled=false'])
    await waitFor(mongo, 'Waiting for connections')

    await mongoose.connect(uri)
    await User.init()
    await Book.init()
    api = start(process.execPath, ['index.js'], {
      ...process.env, MONGODB_URI: uri, PORT: String(appPort), HOST: '127.0.0.1',
      JWT_SECRET: 'synthetic-test-only-' + randomUUID(),
      CLOUDINARY_CLOUD_NAME: 'synthetic-placeholder',
      CLOUDINARY_API_KEY: 'synthetic-placeholder',
      CLOUDINARY_API_SECRET: 'synthetic-placeholder'
    })
    await waitFor(api, 'Database Connected Successfully')
    await waitFor(api, 'Server is running on port')
    const base = 'http://127.0.0.1:' + appPort

    const request = async (path, method = 'GET', token, body) => {
      const response = await fetch(base + path, {
        method,
        headers: {...(token ? {Authorization: 'Bearer ' + token} : {}), ...(body ? {'Content-Type': 'application/json'} : {})},
        ...(body ? {body: JSON.stringify(body)} : {}),
        signal: AbortSignal.timeout(10000)
      })
      return {status: response.status, data: response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text()}
    }

    const password = 'fictional-test-password'
    let firstToken, firstId, otherToken, otherId, storedBookId

    await t.test('actual server root 200, database readiness no-store, and missing token 401', async () => {
      assert.deepEqual(await request('/'), {status:200,data:'Server is running successfully'})
      assert.equal((await request('/api/books')).status,401)
      const ready = await fetch(base + '/healthz', { signal: AbortSignal.timeout(5000) })
      assert.equal(ready.status, 200)
      assert.equal(ready.headers.get('cache-control'), 'no-store')
      assert.deepEqual(await ready.json(), { status: 'ready', database: true })
    })
    await t.test('register two accounts, persist bcrypt hashes, return no passwords, reject duplicates', async () => {
      for (const name of ['reader-one','reader-two']) {
        const result = await request('/api/auth/register','POST',null,{username:name,email:name+'@example.invalid',password})
        assert.equal(result.status,201,JSON.stringify(result.data))
        assert.ok(result.data.token)
        assert.equal(Object.hasOwn(result.data.user,'password'),false)
        const stored = await User.findOne({email:name+'@example.invalid'})
        assert.ok(stored)
        assert.notEqual(stored.password,password)
        assert.ok(await bcrypt.compare(password,stored.password))
        if (name==='reader-one') {firstId=stored._id;firstToken=result.data.token}
        else {otherId=stored._id;otherToken=result.data.token}
      }
      assert.equal((await request('/api/auth/register','POST',null,{username:'another',email:'reader-one@example.invalid',password})).status,400)
    })
    await t.test('bcrypt compatibility: existing hash login and incorrect password denial', async () => {
      // Insert a representative legacy-format record directly, not through the new hook.
      const oldHash=await bcrypt.hash(password,10)
      await User.collection.insertOne({username:'legacy-reader',email:'legacy@example.invalid',password:oldHash,profileImage:'',createdAt:new Date(),updatedAt:new Date()})
      const old = await request('/api/auth/login','POST',null,{email:'legacy@example.invalid',password})
      assert.equal(old.status,200)
      assert.ok(old.data.token)
      const wrong = await request('/api/auth/login','POST',null,{email:'reader-one@example.invalid',password:'wrong-password'})
      assert.equal(wrong.status,401)
      const valid = await request('/api/auth/login','POST',null,{email:'reader-one@example.invalid',password})
      assert.equal(valid.status,200)
      assert.equal(valid.data.user.id,firstId.toString())
      assert.equal(Object.hasOwn(valid.data.user,'password'),false)
    })
    await t.test('unchanged password remains unchanged on profile save; new password is hashed', async () => {
      const account = await User.findById(firstId)
      const initialHash=account.password
      account.profileImage='https://example.invalid/fictional.png'
      await account.save()
      assert.equal((await User.findById(firstId)).password,initialHash)
      account.password='new-fictional-password'
      await account.save()
      const updated=await User.findById(firstId)
      assert.notEqual(updated.password,'new-fictional-password')
      assert.notEqual(updated.password,initialHash)
      assert.ok(await bcrypt.compare('new-fictional-password',updated.password))
      assert.equal((await request('/api/auth/login','POST',null,{email:'reader-one@example.invalid',password:'new-fictional-password'})).status,200)
      assert.equal((await request('/api/auth/login','POST',null,{email:'reader-one@example.invalid',password})).status,401)
    })
    await t.test('real book persistence, populated list, per-user filtering and owner-only non-Cloudinary deletion', async () => {
      // Seed synthetic image URL locally: this test performs no third-party upload.
      const book=await Book.create({title:'Fictional title',caption:'Synthetic record',rating:5,image:'https://example.invalid/synthetic.png',user:firstId})
      storedBookId=book._id.toString()
      await Book.create({title:'Other fictional book',caption:'Second account',rating:4,image:'https://example.invalid/other.png',user:otherId})
      const list=await request('/api/books?page=1&limit=5','GET',firstToken)
      assert.equal(list.status,200)
      assert.equal(list.data.books.length,2)
      assert.ok(list.data.books.some(x=>x.user.username==='reader-one'))
      assert.ok(list.data.books.every(x=>!Object.hasOwn(x.user,'password')))
      const own=await request('/api/books/user','GET',firstToken)
      assert.equal(own.status,200)
      assert.deepEqual(own.data.books.map(x=>x._id),[storedBookId])
      assert.equal((await request('/api/books/'+storedBookId,'DELETE',otherToken)).status,401)
      assert.ok(await Book.findById(storedBookId))
      assert.equal((await request('/api/books/'+storedBookId,'DELETE',firstToken)).status,200)
      assert.equal(await Book.findById(storedBookId),null)
      assert.equal((await request('/api/books/'+storedBookId,'DELETE',firstToken)).status,404)
    })
    await t.test('deleted account token fails after real database lookup', async () => {
      await User.deleteOne({_id:firstId})
      assert.equal((await request('/api/books','GET',firstToken)).status,401)
    })
    await t.test('database loss becomes unavailable and guarded routes fail promptly', async () => {
      await mongoose.disconnect()
      await stop(mongo)
      // Connection state changes after the driver detects the loss; health does not
      // make a separate DB round trip or promise instantaneous failure detection.
      let health
      for (let i = 0; i < 125; i++) {
        health = await request('/healthz')
        if (health.status === 503) break
        await pause(200)
      }
      assert.deepEqual(health, {status:503,data:{status:'unavailable',database:false}})
      assert.deepEqual(await request('/api/books','GET',otherToken), {status:503,data:{message:'Database unavailable'}})
    })
    await t.test('database recovery restores readiness and preserves the other account', async () => {
      mongo = start(binary, ['--bind_ip','127.0.0.1','--port',String(mongoPort),'--dbpath',dbpath,'--quiet','--nounixsocket','--setParameter','diagnosticDataCollectionEnabled=false'])
      await waitFor(mongo,'Waiting for connections')
      let health
      for (let i = 0; i < 125; i++) {
        health = await request('/healthz')
        if (health.status === 200) break
        await pause(200)
      }
      assert.deepEqual(health,{status:200,data:{status:'ready',database:true}})
      const own=await request('/api/books/user','GET',otherToken)
      assert.equal(own.status,200)
      assert.equal(own.data.books.length,1)
      assert.equal(own.data.books[0].title,'Other fictional book')
    })
    await t.test('SIGTERM shuts down the real HTTP listener and driver', async () => {
      const exited = once(api.child, 'exit')
      api.child.kill('SIGTERM')
      const [code, signal] = await exited
      assert.equal(code, 0, api.output())
      assert.equal(signal, null)
      await assert.rejects(fetch(base + '/healthz', { signal: AbortSignal.timeout(2000) }))
    })
  } finally {
    await stop(api)
    await mongoose.disconnect()
    await stop(mongo)
    // Only remove the temporary directory created by this test, never a caller DB.
    await rm(dbpath,{recursive:true,force:true})
  }
})


test('missing or unavailable database exits nonzero before binding HTTP', { timeout: 25000 }, async () => {
  for (const kind of ['missing', 'unavailable']) {
    const appPort=await freePort()
    const unusedDbPort=await freePort()
    const uri=kind==='missing' ? '' : 'mongodb://127.0.0.1:'+unusedDbPort+'/book_unavailable?serverSelectionTimeoutMS=1000'
    const api=start(process.execPath,['index.js'],{...process.env,MONGODB_URI:uri,PORT:String(appPort),HOST:'127.0.0.1',JWT_SECRET:'synthetic-test-only-'+randomUUID(),CLOUDINARY_CLOUD_NAME:'synthetic-placeholder',CLOUDINARY_API_KEY:'synthetic-placeholder',CLOUDINARY_API_SECRET:'synthetic-placeholder'})
    try {
      const exited=once(api.child,'exit')
      await pause(300)
      await assert.rejects(fetch('http://127.0.0.1:'+appPort+'/healthz',{signal:AbortSignal.timeout(2000)}))
      const [code,signal]=await exited
      assert.equal(code,1,api.output())
      assert.equal(signal,null)
      assert.match(api.output(),/Database startup failed/)
      assert.doesNotMatch(api.output(),/Server is running on port/)
      if (uri) assert.ok(!api.output().includes(uri),'Database URI must not be logged')
    } finally { await stop(api) }
  }
})
