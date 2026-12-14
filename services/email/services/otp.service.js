const crypto = require('crypto');
const emailServices = require('./email.service');
const User = require('../../user/model/user_model');

const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

// email -> { hash, expires, attempts, sentAt }
// In memory: fine for a single server instance. Use Redis/DB if you scale out.
const pending = new Map();

const norm = (email) => String(email || '').trim().toLowerCase();

function secret() {
    const s = process.env.OTP_SECRET;
    if (!s || s.length < 32) throw new Error('OTP_SECRET must be set (32+ chars). See .env.example');
    return s;
}

const digest = (email, otp) =>
    crypto.createHmac('sha256', secret()).update(`${email}.${otp}`).digest();

// Drop expired entries now and then so the map cannot grow forever.
setInterval(() => {
    const now = Date.now();
    for (const [k, v] of pending) if (v.expires < now) pending.delete(k);
}, 60 * 1000).unref();

function buildEmail(email, otp) {
    const primaryColor = "#008000";
    return {
        email,
        subject: "Login Verification",
        body: `Your verification code is ${otp}`,
        html: `<div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
            <div style="background-color: ${primaryColor}; padding: 20px; text-align: center;">
                <h1 style="color: white; margin: 0; font-size: 24px;">ELIZABETH AOKO MEMORIAL MEDICAL CENTER</h1>
            </div>
            <div style="padding: 40px; color: #333; line-height: 1.6;">
                <h2 style="margin-top: 0; color: #333;">Login Verification</h2>
                <p>Hello,</p>
                <p>Use the code below to finish signing in to the hospital system:</p>
                <div style="text-align: center; margin: 30px 0;">
                    <div style="display: inline-block; padding: 15px 30px; background-color: #f4f4f4; border-radius: 5px; border: 1px dashed ${primaryColor};">
                        <span style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: ${primaryColor};">${otp}</span>
                    </div>
                </div>
                <p style="font-size: 14px; color: #666;">This code is valid for <b>5 minutes</b>. If you did not request it, ignore this email and tell your administrator.</p>
                <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
                <p style="font-size: 12px; color: #999; text-align: center;">
                    &copy; ${new Date().getFullYear()} Studio5ive Org. <br>
                    Automated message, please do not reply.
                </p>
            </div>
        </div>`,
    };
}

/**
 * Sends a login OTP if the email belongs to an active user.
 * The caller always gets the same result either way, so this cannot be used
 * to discover which emails are registered.
 */
async function sendOTP(params) {
    const email = norm(params?.email);
    if (!email) throw Object.assign(new Error('Email is required'), { status: 400 });

    const user = await User.findByEmail(params.email);
    if (!user || user.active === false) return;

    const existing = pending.get(email);
    if (existing && Date.now() - existing.sentAt < RESEND_COOLDOWN_MS) {
        throw Object.assign(new Error('Please wait a minute before requesting another code'), { status: 429 });
    }

    const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    pending.set(email, {
        hash: digest(email, otp),
        expires: Date.now() + OTP_TTL_MS,
        attempts: 0,
        sentAt: Date.now(),
    });

    await new Promise((resolve, reject) => {
        emailServices.sendEmail(buildEmail(user.email, otp), (err) => (err ? reject(err) : resolve()));
    }).catch((err) => {
        pending.delete(email);
        throw err;
    });
}

/** Returns the user on success, or null. Codes are single-use and limited to 5 tries. */
async function verifyOTP(params) {
    const email = norm(params?.email);
    const otp = String(params?.otp || '').trim();
    const entry = pending.get(email);

    if (!entry || !/^\d{6}$/.test(otp)) return null;
    if (Date.now() > entry.expires) {
        pending.delete(email);
        return null;
    }

    entry.attempts += 1;
    if (entry.attempts > MAX_ATTEMPTS) {
        pending.delete(email);
        return null;
    }

    const given = digest(email, otp);
    if (given.length !== entry.hash.length || !crypto.timingSafeEqual(given, entry.hash)) return null;

    pending.delete(email);
    const user = await User.findByEmail(params.email);
    return user && user.active !== false ? user : null;
}

module.exports = { sendOTP, verifyOTP };
