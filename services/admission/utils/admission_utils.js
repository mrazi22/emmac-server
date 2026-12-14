const User = require('../../user/model/user_model');
const Note = require('../../notes/model/notes_model');
const NoteUtils = require('../../notes/utils/notes_utils');
const Order = require('../../order/model/order_model');
const OrderUtils = require('../../order/utils/order_utils');
const Ward = require('../../ward/model/ward_model');
const WardUtil = require('../../ward/utils/ward_utils');
const Bed = require('../../bed/model/bed_model');
const BedUtil = require('../../bed/utils/bed_utils');

class AdmissionUtils {
    static async populate(data) {
        if (!data) return null;

        if (Array.isArray(data)) {
            return await Promise.all(data.map(item => this._populateSingle(item)));
        }
        return await this._populateSingle(data);
    }

    static async _populateSingle(admission) {
        try {
            // Fetch Creator (User)
            const creatorData = await User.findById(admission.created_by);
            if (creatorData) delete creatorData.password;

            // Fetch Note (Deep populate: Note -> Triage -> Visit -> Patient)
            let noteData = await Note.findById(admission.note);
            if (noteData) {
                noteData = await NoteUtils.populate(noteData);
            }

            // Fetch Order (Deep populate: Order -> Items -> Catalog)
            let orderData = null;
            if (admission.order) {
                const rawOrder = await Order.findById(admission.order);
                if (rawOrder) {
                    orderData = await OrderUtils.populate(rawOrder);
                }
            }

            // Fetch Ward
            let wardData = await Ward.findById(admission.ward);
            if (wardData) {
                wardData = await WardUtil.populate(wardData);
            }

            // Fetch Bed
            let bedData = await Bed.findById(admission.bed);
            if (bedData) {
                bedData = await BedUtil.populate(bedData);
            }

            return {
                ...admission,
                created_by: creatorData || null,
                note: noteData || null,
                order: orderData || null, // Added populated order
                ward: wardData || null,
                bed: bedData || null
            };
        } catch (error) {
            console.error("Error populating admission data:", error);
            return admission;
        }
    }
}

module.exports = AdmissionUtils;