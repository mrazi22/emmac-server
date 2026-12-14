const Gateway = require('../model/gateway_model');

class GatewayUtil {
    static gatewayCache = new Map();

    static async getGateway(id) {
        if (!id) return null;
        if (this.gatewayCache.has(id)) return this.gatewayCache.get(id);

        const gateway = await Gateway.findById(id);
        if (gateway) {
            this.gatewayCache.set(id, gateway);
        }
        return gateway;
    }

    static invalidateCache(id) {
        if (this.gatewayCache.has(id)) {
            this.gatewayCache.delete(id);
        }
    }
}

module.exports = GatewayUtil;