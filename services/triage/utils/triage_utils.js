const User = require('../../user/model/user_model');
const Visit = require('../../visit/model/visit_model');
const VisitUtil = require('../../visit/utils/visit_utils');

class TriageUtils {
    static async populate(data) {
        if (!data) return null;

        if (Array.isArray(data)) {
            return await Promise.all(data.map(item => this._populateSingle(item)));
        }
        return await this._populateSingle(data);
    }

    static async _populateSingle(triage) {
        try {
            const recorderData = await User.findById(triage.recorded_by);
            if (recorderData) delete recorderData.password;

            let visitData = await Visit.findById(triage.visit);
            const visit = await VisitUtil._populateSingle(visitData);

            return {
                ...triage,
                recorded_by: recorderData || null,
                visit: visit || null
            };
        } catch (error) {
            console.error("Error populating triage data:", error);
            return triage;
        }
    }
}

module.exports = TriageUtils;