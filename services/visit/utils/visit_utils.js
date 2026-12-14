const User = require('../../user/model/user_model');
const Patient = require('../../patient/model/patient_model');

class VisitUtils {

    static async populate(data) {
        if (!data) return null;

        if (Array.isArray(data)) {
            return await Promise.all(data.map(visit => this._populateSingle(visit)));
        }
        return await this._populateSingle(data);
    }

    static async _populateSingle(visit) {
        try {
            const patientData = await Patient.findById(visit.patient);
            const creatorData = await User.findById(visit.created_by);

            if (creatorData) {
                delete creatorData.password;
            }

            return {
                ...visit,
                patient: patientData || null,
                created_by: creatorData || null
            };
        } catch (error) {
            console.error("Error populating visit data:", error);
            return visit;
        }
    }
}

module.exports = VisitUtils;