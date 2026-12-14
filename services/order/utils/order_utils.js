// orders/utils/order_utils.js
const User = require("../../user/model/user_model");
const Visit = require("../../visit/model/visit_model");
const VisitUtils = require("../../visit/utils/visit_utils");
const Catalog = require("../../catalog/model/catalog_model");

class OrderUtils {
    static _safeJson(val) {
        try {
            if (!val) return null;
            if (typeof val === "object") return val;
            return JSON.parse(val);
        } catch {
            return null;
        }
    }

    static async populate(data) {
        if (!data) return null;
        if (Array.isArray(data)) {
            return await Promise.all(data.map((item) => this._populateSingle(item)));
        }
        return await this._populateSingle(data);
    }

    static async _populateSingle(order) {
        try {
            // ✅ created_by
            const creatorData = await User.findById(order.created_by);
            if (creatorData) delete creatorData.password;

            // ✅ requested_by (internal requisitions)
            let requestedByData = null;
            if (order.requested_by) {
                requestedByData = await User.findById(order.requested_by);
                if (requestedByData) delete requestedByData.password;
            }

            // ✅ visit (may be null for internal orders)
            let visitData = null;
            if (order.visit) {
                visitData = await Visit.findById(order.visit);
                if (visitData) visitData = await VisitUtils.populate(visitData);
            }

            // ✅ JSON-safe parse items + insurance + lab_orders
            const rawItems = this._safeJson(order.items) || [];
            const rawInsurance = this._safeJson(order.insurance) || order.insurance || null;
            const rawLabOrders = this._safeJson(order.lab_orders) || order.lab_orders || null;

            // ✅ populate items with catalog details
            let populatedItems = [];
            if (Array.isArray(rawItems)) {
                populatedItems = await Promise.all(
                    rawItems.map(async (item) => {
                        const catalogItem = await Catalog.findById(item.id);

                        if (catalogItem) {
                            return {
                                ...catalogItem,
                                units: item.units,
                                selling_price: item.selling_price,
                            };
                        }

                        return {
                            ...item,
                            name: "Unknown Item (Deleted)",
                            code: "N/A",
                        };
                    })
                );
            }

            return {
                ...order, // ✅ keeps requested_by, is_internal, department, cost_center, etc.

                created_by: creatorData || null,

                // ✅ add a populated object too (front-end can use either)
                requested_by: order.requested_by || null, // keep raw id
                requested_by_user: requestedByData || null,

                visit: visitData || null,

                insurance: rawInsurance,
                lab_orders: rawLabOrders,

                items: populatedItems,
            };
        } catch (error) {
            console.error("Error populating order data:", error);
            return order;
        }
    }
}

module.exports = OrderUtils;
