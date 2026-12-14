const User = require("../../user/model/user_model");

class AdmissionVitalsUtils {
    static async populate(data) {
        if (!data) return null;

        if (Array.isArray(data)) {
            return Promise.all(data.map((x) => this._populateSingle(x)));
        }
        return this._populateSingle(data);
    }

    static async _populateSingle(v) {
        try {
            let u = null;
            if (v.created_by) {
                u = await User.findById(v.created_by);
                if (u) delete u.password;
            }
            return { ...v, created_by: u || null };
        } catch (e) {
            console.error("Error populating admission vitals:", e);
            return v;
        }
    }
}

module.exports = AdmissionVitalsUtils;
