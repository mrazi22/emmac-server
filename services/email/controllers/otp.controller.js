const otpService = require("../services/otp.service");
const { signToken } = require("../../../middleware/auth");

exports.otpLogin = async (req, res) => {
    try {
        await otpService.sendOTP(req.body);
        // Same answer whether or not the email is registered.
        return res.status(200).json({
            success: true,
            message: "If that email belongs to an active account, a verification code has been sent.",
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        console.error("otpLogin error:", error);
        return res.status(500).json({ success: false, message: "Could not send verification code" });
    }
};

exports.verifyOTP = async (req, res) => {
    try {
        const user = await otpService.verifyOTP(req.body);
        if (!user) {
            return res.status(400).json({ success: false, message: "Invalid or expired code" });
        }
        const { password, ...safe } = user;
        return res.status(200).json({
            success: true,
            message: "OTP Verified Successfully.",
            data: safe,
            token: signToken(user),
        });
    } catch (error) {
        console.error("verifyOTP error:", error);
        return res.status(500).json({ success: false, message: "Verification failed" });
    }
};
