const Ward = require('../../ward/model/ward_model');
const WardUtils = require('../../ward/utils/ward_utils');

class BedUtils {
    static async populate(data) {
        if (!data) return null;

        if (Array.isArray(data)) {
            return await Promise.all(data.map(item => this._populateSingle(item)));
        }
        return await this._populateSingle(data);
    }

    static async _populateSingle(bed) {
        try {
            let wardData = await Ward.findById(bed.ward);

            if (wardData) {
               wardData = await WardUtils.populate(wardData);
            }

            return {
                ...bed,
                ward: wardData || null
            };
        } catch (error) {
            console.error("Error populating bed data:", error);
            return bed;
        }
    }
}

module.exports = BedUtils;