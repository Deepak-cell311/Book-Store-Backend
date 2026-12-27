import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import 'dotenv/config'
import User from '../models/User.js'

const unauthorized = (res) => res.status(401).json({ message: 'Invalid or missing authorization token' })

const protectRoute = async (req, res, next) => {
    // Authorization schemes are case-insensitive. Accept exactly one Bearer JWT.
    const authorization = req.get('Authorization')
    const match = typeof authorization === 'string' && /^Bearer[ \t]+([^\s]+)$/i.exec(authorization)
    if (!match) return unauthorized(res)

    const secret = process.env.JWT_SECRET
    if (!secret || !secret.trim()) {
        return res.status(503).json({ message: 'Authentication service unavailable' })
    }

    let decoded
    try {
        // Existing tokens are signed with HS256. Do not accept other algorithms.
        decoded = jwt.verify(match[1], secret, { algorithms: ['HS256'] })
    } catch {
        return unauthorized(res)
    }

    // Reject malformed claims before passing them to Mongoose.
    if (typeof decoded !== 'object' || !decoded || typeof decoded.userId !== 'string' ||
        !mongoose.isObjectIdOrHexString(decoded.userId)) {
        return unauthorized(res)
    }

    try {
        const user = await User.findById(decoded.userId).select('-password')
        if (!user) return unauthorized(res)
        req.user = user
        return next()
    } catch {
        // Never return database error messages or internal implementation details.
        return res.status(500).json({ message: 'Authentication service error' })
    }
}

export default protectRoute
