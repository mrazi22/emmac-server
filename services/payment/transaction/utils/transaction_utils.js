const User = require('../../../user/model/user_model');
const Invoice = require('../../invoice/model/invoice_model');
const InvoiceUtils = require('../../invoice/utils/invoice_utils');
const Method = require('../../method/model/method_model');
const MethodUtils = require('../../method/utils/method_utils');

class TransactionUtil {
    static async populate(data) {
        if (!data) return null;

        if (Array.isArray(data)) {
            return await Promise.all(data.map(item => this._populateSingle(item)));
        }
        return await this._populateSingle(data);
    }

    static async _populateSingle(transaction) {
        try {
            const performerData = await User.findById(transaction.performed_by);
            if (performerData) delete performerData.password;

            let invoiceData = null;
            if (transaction.invoice) {
                const rawInvoice = await Invoice.findById(transaction.invoice);
                if (rawInvoice) {
                    invoiceData = await InvoiceUtils.populate(rawInvoice);
                }
            }

            let methodData = null;
            if (transaction.method) {
                const rawMethod = await Method.findById(transaction.method);
                if (rawMethod) {
                    methodData = await MethodUtils.populate(rawMethod);
                }
            }

            return {
                ...transaction,
                performed_by: performerData || null,
                invoice: invoiceData || null,
                method: methodData || null
            };
        } catch (error) {
            console.error("Error populating transaction data:", error);
            return transaction;
        }
    }
}

module.exports = TransactionUtil;