const Triage = require('../../triage/model/triage_model');
const TriageUtils = require('../../triage/utils/triage_utils');
const User = require('../../user/model/user_model');

class TicketUtils {
    static async populate(data) {
        if (!data) return null;

        if (Array.isArray(data)) {
            return await Promise.all(data.map(item => this._populateSingle(item)));
        }
        return await this._populateSingle(data);
    }

    static async _populateSingle(ticket) {
        try {
            const pickedByData = await User.findById(ticket.picked_by);
            if (pickedByData) delete pickedByData.password;

            let triageData = await Triage.findById(ticket.triage);

            if (triageData) {
                triageData = await TriageUtils.populate(triageData);
            }

            return {
                ...ticket,
                picked_by: pickedByData || null,
                triage: triageData || null
            };
        } catch (error) {
            console.error("Error populating ticket data:", error);
            return ticket;
        }
    }
}

module.exports = TicketUtils;