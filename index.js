require('dotenv').config();
const http = require("http");
const express = require("express");
const path = require("path");
const app = express();
const port = process.env.PORT || 1500;
const server = http.createServer(app);
const { Server } = require("socket.io");
const cors = require('cors');
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const { authenticate, verifyToken } = require("./middleware/auth");
const { sanitizeResponses } = require("./middleware/sanitize");
const User = require("./services/user/model/user_model");

const API_PREFIX = `${process.env.API || ""}${process.env.VERSION || ""}`;

// Fail fast if secrets are missing rather than running insecurely.
for (const k of ["JWT_SECRET", "OTP_SECRET", "MPESA_CALLBACK_SECRET"]) {
    if (!process.env[k] || process.env[k].length < 24) {
        console.error(`Missing or too-short ${k}. Copy .env.example to .env and fill it in.`);
        process.exit(1);
    }
}

const allowedOrigins = (process.env.CORS_ORIGINS || "")
    .split(",").map((o) => o.trim()).filter(Boolean);

const corsOptions = {
    origin(origin, cb) {
        // no Origin header = curl / server-to-server (e.g. the M-Pesa callback)
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
        return cb(new Error("Not allowed by CORS"));
    },
    credentials: true,
};

const io = new Server(server, {
    cors: { origin: allowedOrigins, methods: ["GET", "POST"], credentials: true },
});

global.io = io;

// Sockets must present a valid token; each user is placed in their own room.
io.use(async (socket, next) => {
    try {
        const token = socket.handshake.auth?.token;
        if (!token) return next(new Error("Authentication required"));
        const payload = verifyToken(token);
        const user = await User.findById(payload.sub);
        if (!user || user.active === false) return next(new Error("Account not available"));
        socket.userId = user.id;
        next();
    } catch {
        next(new Error("Invalid token"));
    }
});

io.on("connection", (socket) => {
    socket.join(socket.userId);
    socket.on("disconnect", () => {});
});

const userService = require('./services/user/user_service');
const emailService = require('./services/email/app');
const patientService = require('./services/patient/patient_service');
const visitService = require('./services/visit/visit_service');
const triageService = require('./services/triage/triage_service');
const ticketService = require('./services/tickets/tickets_service');
const queueService = require('./services/queue/queue_service');
const noteService = require('./services/notes/notes_service');
const catalogService = require('./services/catalog/catalog_service');
const orderService = require('./services/order/order_service');
const invoiceService = require('./services/payment/invoice/invoice_service');
const gatewayService = require('./services/payment/gateway/gateway_service');
const methodService = require('./services/payment/method/method_service');
const transactionService = require('./services/payment/transaction/transaction_service');
const mpesaService = require('./services/payment/type/mpesa/mpesa_service');
const wardService = require('./services/ward/ward_service');
const bedService = require('./services/bed/bed_service');
const admissionService = require('./services/admission/admission_service');
const chargesService = require('./services/charges/charges_service');
const admissionDayService = require('./services/admission_day/admission_day_service');
const nursingService = require('./services/nursing_notes/nursing_notes_service');
const dailyvitalsService = require('./services/admission_day_vitals/admission_day_vitals_service');

app.set("trust proxy", 1); // behind ngrok / a reverse proxy
app.disable("x-powered-by");
app.use(helmet());
app.use(cors(corsOptions));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(sanitizeResponses);

// Brute-force protection
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { status: false, success: false, message: "Too many attempts. Try again later." },
});
app.use(`${API_PREFIX}/users/login`, authLimiter);
app.use(`${API_PREFIX}/email`, authLimiter);
app.use(rateLimit({ windowMs: 60 * 1000, limit: 3000, standardHeaders: true, legacyHeaders: false }));

// Everything needs a valid token except these.
const isPublic = (req) => {
    const p = req.path;
    if (req.method === "GET" && (p === `${API_PREFIX}/check` || p === `${process.env.VERSION}/check`)) return true;
    if (req.method !== "POST") return false;
    if (p === `${API_PREFIX}/users/login`) return true;
    if (p === `${API_PREFIX}/email/otp-login` || p === `${API_PREFIX}/email/otp-verify`) return true;
    // M-Pesa callback: protected by an unguessable path secret checked in the controller
    if (p.startsWith(`${API_PREFIX}/payment/mpesa/callback/`)) return true;
    return false;
};
app.use((req, res, next) => (isPublic(req) ? next() : authenticate(req, res, next)));

app.use(userService);
app.use(emailService);
app.use(patientService);
app.use(visitService);
app.use(triageService);
app.use(ticketService);
app.use(queueService);
app.use(noteService);
app.use(catalogService);
app.use(orderService);
app.use(invoiceService);
app.use(gatewayService);
app.use(methodService);
app.use(transactionService);
app.use(mpesaService);
app.use(wardService);
app.use(bedService);
app.use(admissionService);
app.use(chargesService);
app.use(admissionDayService);
app.use(nursingService);
app.use(dailyvitalsService)


const health = (req, res) => res.json("Your app is working fine");
app.get(`${API_PREFIX}/check`, health);
app.get(`${process.env.VERSION}/check`, health);

// Unknown routes + last-resort error handler (no stack traces to clients)
app.use((req, res) => res.status(404).json({ status: false, message: "Not found" }));
app.use((err, req, res, next) => {
    if (err && err.message === "Not allowed by CORS") {
        return res.status(403).json({ status: false, message: "Origin not allowed" });
    }
    console.error("Unhandled error:", err);
    res.status(500).json({ status: false, message: "Internal Server Error" });
});

server.listen(port, "0.0.0.0", () => {
    console.log(`server started on port ${port} at ${new Date()}`);
});