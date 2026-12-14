const User = require('../../user/model/user_model');
const Triage = require('../../triage/model/triage_model');
const TriageUtils = require('../../triage/utils/triage_utils');

class NoteUtils {
    static async populate(data) {
        if (!data) return null;

        if (Array.isArray(data)) {
            return await Promise.all(data.map(item => this._populateSingle(item)));
        }
        return await this._populateSingle(data);
    }

    static async _populateSingle(note) {
        try {
            const doctorData = await User.findById(note.doctor);
            if (doctorData) delete doctorData.password;

            let triageData = await Triage.findById(note.triage);

            if (triageData) {
                triageData = await TriageUtils.populate(triageData);
            }

            return {
                ...note,
                doctor: doctorData || null,
                triage: triageData || null
            };
        } catch (error) {
            console.error("Error populating note data:", error);
            return note;
        }
    }
}

module.exports = NoteUtils;