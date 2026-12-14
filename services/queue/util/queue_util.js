const TicketUtils = require('../../tickets/utils/tickets_utils');
const Ticket = require('../../tickets/model/tickets_model');
const User = require('../../user/model/user_model');

class QueueUtils {
    static async populate(data) {
        if (!data) return null;

        if (Array.isArray(data)) {
            return await Promise.all(data.map(item => this._populateSingle(item)));
        }
        return await this._populateSingle(data);
    }

    static async _populateSingle(queueItem) {
        try {
            const performerData = await User.findById(queueItem.performed_by);
            if (performerData) delete performerData.password;

            let ticketData = await Ticket.findById(queueItem.ticket);

            if (ticketData) {
                ticketData = await TicketUtils.populate(ticketData);
            }

            return {
                ...queueItem,
                performed_by: performerData || null,
                ticket: ticketData || null
            };
        } catch (error) {
            console.error("Error populating queue data:", error);
            return queueItem;
        }
    }
}

module.exports = QueueUtils;