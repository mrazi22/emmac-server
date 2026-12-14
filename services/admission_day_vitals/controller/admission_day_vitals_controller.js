const AdmissionDayVitals = require('../model/admission_day_vitals_model');
const { v1: uuidv1 } = require('uuid');

class AdmissionDayVitalsController {

    static async create(req, res) {
        try {
            const { admission_day, recorded_by } = req.body;

            if (!admission_day || !recorded_by) {
                return res.status(400).json({
                    status: false,
                    message: "Missing admission_day or recorded_by"
                });
            }

            const vitals = await AdmissionDayVitals.create({
                id: uuidv1(),
                ...req.body
            });

            res.status(201).json({ status: true, data: vitals });
        } catch (error) {
            res.status(500).json({ status: false, message: error.message });
        }
    }

    static async getByDay(req, res) {
        try {
            const { admissionDayId } = req.params;
            const vitals = await AdmissionDayVitals.findByDay(admissionDayId);
            res.status(200).json({ status: true, data: vitals });
        } catch (error) {
            res.status(500).json({ status: false, message: error.message });
        }
    }
}

module.exports = AdmissionDayVitalsController;
