const AdmissionDay = require('../model/admission_day_model');
const { v1: uuidv1 } = require('uuid');

class AdmissionDayController {

    static async getOrCreateToday(req, res) {
        try {
            const { admission, created_by } = req.body;
            if (!admission || !created_by) {
                return res.status(400).json({
                    status: false,
                    message: "Missing admission or created_by"
                });
            }

            const existing = await AdmissionDay.findToday(admission);
            if (existing) {
                return res.status(200).json({ status: true, data: existing });
            }

            const record = await AdmissionDay.create({
                id: uuidv1(),
                admission,
                day_date: new Date(),
                created_by
            });

            res.status(201).json({ status: true, data: record });
        } catch (error) {
            console.error(error);
            res.status(500).json({ status: false, message: error.message });
        }
    }

    static async getByAdmission(req, res) {
        try {
            const { admissionId } = req.params;
            const records = await AdmissionDay.findByAdmission(admissionId);
            res.status(200).json({ status: true, data: records });
        } catch (error) {
            res.status(500).json({ status: false, message: error.message });
        }
    }
}

module.exports = AdmissionDayController;
