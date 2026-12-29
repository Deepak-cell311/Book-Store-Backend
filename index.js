import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import mongoose from 'mongoose'
import bodyParser from 'body-parser'
import authRoutes from './routers/authRoutes.js'
import bookRoutes from './routers/bookRoutes.js'

const app = express()
const port = process.env.PORT || 5000
const databaseReady = () => mongoose.connection.readyState === 1
let server
let stopping = false

app.use(express.json())
app.use(cors())
app.use(bodyParser.json())

// Preserve the original root response for legacy clients. Health is separate.
app.get('/', (_req, res) => res.send('Server is running successfully'))
app.get('/healthz', (_req, res) => {
    const database = databaseReady() && !stopping
    res.set('Cache-Control', 'no-store').status(database ? 200 : 503)
        .json({ status: database ? 'ready' : 'unavailable', database })
})

// Fail promptly while the driver reports disconnected rather than buffer writes.
app.use('/api', (_req, res, next) => {
    if (!databaseReady() || stopping) {
        return res.set('Cache-Control', 'no-store').status(503).json({ message: 'Database unavailable' })
    }
    next()
})
app.use('/api/auth', authRoutes)
app.use('/api/books', bookRoutes)

async function shutdown(exitCode = 0) {
    if (stopping) return
    stopping = true
    // Do not wait indefinitely for an in-flight request or driver disconnect.
    const deadline = setTimeout(() => {
        console.error('Graceful shutdown timed out')
        process.exit(1)
    }, 10000)
    try {
        if (server?.listening) {
            await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
        }
        await mongoose.disconnect()
        process.exitCode = exitCode
    } catch {
        console.error('Graceful shutdown failed')
        process.exitCode = 1
    } finally {
        clearTimeout(deadline)
    }
}

async function start() {
    try {
        const uri = process.env.MONGODB_URI
        if (!uri?.trim()) throw new Error('MONGODB_URI is missing')
        await mongoose.connect(uri, {serverSelectionTimeoutMS: 10000})
        console.log('Database Connected Successfully')
        // Only bind HTTP once the initial database handshake succeeds.
        server = app.listen(port, process.env.HOST || undefined, () => {
            console.log(`Server is running on port ${port}`)
        })
        server.once('error', () => {
            console.error('HTTP listener failed')
            void shutdown(1)
        })
        process.once('SIGTERM', () => void shutdown())
        process.once('SIGINT', () => void shutdown())
    } catch {
        // Do not leak database connection strings or credentials into logs.
        console.error('Database startup failed: verify MONGODB_URI and database availability')
        await shutdown(1)
    }
}

void start()
