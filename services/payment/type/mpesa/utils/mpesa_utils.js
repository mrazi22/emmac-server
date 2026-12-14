const axios = require('axios');

// Only talk to Safaricom's Daraja hosts. The base URL comes from the database,
// and without this check a bad config could point the server (and the consumer
// key/secret it sends) at any address.
const ALLOWED_HOSTS = new Set(['sandbox.safaricom.co.ke', 'api.safaricom.co.ke']);

class MpesaUtil {
    static isSafeBaseUrl(value) {
        try {
            const u = new URL(String(value));
            return u.protocol === 'https:' && ALLOWED_HOSTS.has(u.hostname);
        } catch {
            return false;
        }
    }

    /** Callback URL registered with Safaricom; the trailing secret stops anyone else posting to it. */
    static callbackUrl() {
        return `${process.env.BASE_URL}${process.env.API}${process.env.VERSION}/payment/mpesa/callback/${process.env.MPESA_CALLBACK_SECRET}`;
    }

    static parseConfig(configArray) {
        const config = {};
        if (Array.isArray(configArray)) {
            configArray.forEach(item => {
                config[item.key] = item.value;
            });
        }
        return config;
    }

    static getTimestamp() {
        const date = new Date();
        const year = date.getFullYear();
        const month = ('0' + (date.getMonth() + 1)).slice(-2);
        const day = ('0' + date.getDate()).slice(-2);
        const hour = ('0' + date.getHours()).slice(-2);
        const minute = ('0' + date.getMinutes()).slice(-2);
        const second = ('0' + date.getSeconds()).slice(-2);
        return `${year}${month}${day}${hour}${minute}${second}`;
    }

    static async getOAuthToken(consumerKey, consumerSecret, baseUrl) {
        const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');

        try {
            const response = await axios.get(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
                headers: {
                    Authorization: `Basic ${auth}`
                }
            });
            return response.data.access_token;
        } catch (error) {
            console.error("M-Pesa Auth Error:", error.response ? error.response.data : error.message);
            throw new Error("Failed to authenticate with M-Pesa");
        }
    }
}

module.exports = MpesaUtil;