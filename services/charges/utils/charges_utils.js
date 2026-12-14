const User = require('../../user/model/user_model');
const Admission = require('../../admission/model/admission_model');
const AdmissionUtils = require('../../admission/utils/admission_utils');
const Catalog = require('../../catalog/model/catalog_model');

class ChargeUtils {
    static async populate(data) {
        if (!data) return null;

        if (Array.isArray(data)) {
            return await Promise.all(data.map(item => this._populateSingle(item)));
        }
        return await this._populateSingle(data);
    }

    static async _populateSingle(charge) {
        try {
            const performerData = await User.findById(charge.performed_by);
            if (performerData) delete performerData.password;

            let admissionData = await Admission.findById(charge.admission);
            if (admissionData) {
                admissionData = await AdmissionUtils.populate(admissionData);
            }

            const catalogData = await Catalog.findById(charge.catalog);

            return {
                ...charge,
                performed_by: performerData || null,
                admission: admissionData || null,
                catalog: catalogData || null
            };
        } catch (error) {
            console.error("Error populating charge data:", error);
            return charge;
        }
    }
}

module.exports = ChargeUtils;