const User = require('../../../user/model/user_model');
const Order = require('../../../order/model/order_model');
const OrderUtils = require('../../../order/utils/order_utils');

class InvoiceUtils {
    static async populate(data) {
        if (!data) return null;

        if (Array.isArray(data)) {
            return await Promise.all(data.map(item => this._populateSingle(item)));
        }
        return await this._populateSingle(data);
    }

    static async _populateSingle(invoice) {
        try {
            const creatorData = await User.findById(invoice.created_by);
            if (creatorData) delete creatorData.password;

            let orderData = null;
            if (invoice.order) {
                const rawOrder = await Order.findById(invoice.order);
                if (rawOrder) {
                    orderData = await OrderUtils.populate(rawOrder);
                }
            }

            return {
                ...invoice,
                created_by: creatorData || null,
                order: orderData || null
            };
        } catch (error) {
            console.error("Error populating invoice data:", error);
            return invoice;
        }
    }
}

module.exports = InvoiceUtils;