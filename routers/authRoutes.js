import express from 'express'
const router = express.Router()
import bcrypt from 'bcryptjs'
import User from '../models/User.js'
import jwt from 'jsonwebtoken'
import crypto from 'node:crypto'


const generateToken = (userId) => {
    return jwt.sign({ userId }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '10d' })
}

// Perform a password comparison even for a missing account, using an unusable
// process-local dummy hash. This avoids a large timing difference on login.
const dummyHash = bcrypt.hashSync('not-a-real-user-password-' + crypto.randomUUID(), 10)
const isNonEmptyString = (value) => typeof value === 'string' && value.trim().length > 0
const keyConfigured = () => Boolean(process.env.JWT_SECRET?.trim())
const authUnavailable = (res) => res.status(503).json({ message: 'Authentication service unavailable' })
const invalidCredentials = (res) => res.status(401).json({ message: 'Invalid credentials' })

router.post("/register", async (req, res) => {
    // res.status(200).send("Regsitser route")
    try {
        const { username, email, password } = req.body ?? {}
        if (![username, email, password].every(isNonEmptyString)) {
            return res.status(400).json({ message: "Please fill all fields" })
        }

        if (password.length < 6) return res.status(400).json({ message: "Password should be at least 6 characters" })
        if (username.length < 3) return res.status(400).json({ message: "Username should be at least 3 characters" })
        if (!keyConfigured()) return authUnavailable(res)

        const userExist = await User.findOne({ email })
        if (userExist) return res.status(400).json({ message: "Email already exist" })

        // Get random avatar
        const profileImage = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(username)}`
        const newUser = new User({ username, password, email, profileImage })
        await newUser.save()

        // Json Token
        const token = generateToken(newUser._id)
        return res.status(201).json({ message: "User Registered successfully", token, user: { _id: newUser._id, username: newUser.username, email: newUser.email, profileImage: newUser.profileImage } })

    } catch (error) {
        if (error?.code === 11000) return res.status(409).json({ message: "Account already exists" })
        return res.status(500).json({ message: "User Registration failed" })
    }
})

router.post("/login", async (req, res) => {

    try {
        const { email, password } = req.body ?? {}
        if (![email, password].every(isNonEmptyString)) {
            return res.status(400).json({ message: "Please fill all fields" })
        }
        if (!keyConfigured()) return authUnavailable(res)
        const userExist = await User.findOne({ email })
        if (!userExist) {
            await bcrypt.compare(password, dummyHash)
            return invalidCredentials(res)
        }
        const matchPassword = await userExist.comparePassword(password)
        if (!matchPassword) return invalidCredentials(res)

        const token = generateToken(userExist._id)

        return res.status(200).json({
            message: "User Login successfully", 
            token, 
            user: {
                id: userExist._id, 
                email: userExist.email, 
                profileImage: userExist.profileImage
            }})
    } catch (error) {
        return res.status(500).json({ message: "User login failed" })
    }
})

export default router