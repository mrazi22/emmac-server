const Admission = require("../model/admission_model");
const AdmissionVitals = require("../model/admission_vitals_model");
const AdmissionVitalsUtils = require("../utils/admission_vitals_utils");

class AdmissionVitalsController {
    // GET /admissions/:id/vitals
    static async list(req, res) {
        try {
            const { id } = req.params;

            const existing = await Admission.findById(id);
            if (!existing) {
                return res
                    .status(404)
                    .json({ status: false, message: "Admission not found" });
            }

            // ✅ FIX: model method is listByAdmission(admissionId)
            const rows = await AdmissionVitals.listByAdmission(id);
            const populated = await AdmissionVitalsUtils.populate(rows);

            return res.status(200).json({ status: true, data: populated });
        } catch (error) {
            console.error("Error list admission vitals:", error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    // POST /admissions/:id/vitals
    static async create(req, res) {
        try {
            const { id } = req.params; // ✅ admission id from URL
            const payload = req.body || {};

            const existing = await Admission.findById(id);
            if (!existing) {
                return res
                    .status(404)
                    .json({ status: false, message: "Admission not found" });
            }

            // ✅ required
            const created_by = payload.created_by;
            if (!created_by) {
                return res
                    .status(400)
                    .json({ status: false, message: "Missing required field: created_by" });
            }

            // helpers
            const toInt = (v) =>
                v === undefined || v === null || v === ""
                    ? null
                    : Number.parseInt(String(v), 10);

            const toNum = (v) =>
                v === undefined || v === null || v === "" ? null : Number(v);

            // ✅ IMPORTANT: DB column is "admission" (NOT admission_id)
            const vitals = await AdmissionVitals.create({
                admission: id, // ✅ use id from params
                created_by,
                recorded_at: payload.recorded_at || null,

                temperature: toNum(payload.temperature),
                bp_systolic: toInt(payload.bp_systolic),
                bp_diastolic: toInt(payload.bp_diastolic),
                pulse: toInt(payload.pulse),
                resp_rate: toInt(payload.resp_rate),
                spo2: toNum(payload.spo2),
                weight_kg: toNum(payload.weight_kg),

                notes: payload.notes ?? null,
            });

            const populated = await AdmissionVitalsUtils.populate(vitals);

            return res.status(201).json({
                status: true,
                message: "Admission vitals recorded",
                data: populated,
            });
        } catch (error) {
            console.error("Error create admission vitals:", error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }
}

module.exports = AdmissionVitalsController;
