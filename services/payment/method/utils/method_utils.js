const GatewayUtil = require('../../gateway/utils/gateway_util');

class MethodUtil {
    static async populate(data) {
        if (!data) return null;

        if (Array.isArray(data)) {
            return await Promise.all(data.map(item => this._populateSingle(item)));
        }
        return await this._populateSingle(data);
    }

    static async _populateSingle(method) {
        try {
            const gatewayData = await GatewayUtil.getGateway(method.gateway);

            return {
                ...method,
                gateway: gatewayData || null
            };
        } catch (error) {
            console.error("Error populating method data:", error);
            return method;
        }
    }
}

module.exports = MethodUtil;