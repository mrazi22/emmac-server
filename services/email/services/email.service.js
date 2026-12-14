const nodemailer = require("nodemailer");

async function sendEmail(params, callback) {
    const transporter = nodemailer.createTransport({
        host: process.env.EMAIL_HOST || 'studio5ive.org',
        port: Number(process.env.EMAIL_PORT) || 465,
        secure: (Number(process.env.EMAIL_PORT) || 465) === 465,
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS,
        },
    });

    const mailOptions = {
        from: `"EAM CARE" <${process.env.EMAIL_USER}>`,
        to: params.to || params.email,
        subject: params.subject,
        text: params.body || '',
        html: params.html,
    };

    transporter.sendMail(mailOptions, function (error, info) {
        if (error) {
            return callback(error);
        } else {
            return callback(null, info.response);
        }
    });
}

module.exports = {
    sendEmail
};
