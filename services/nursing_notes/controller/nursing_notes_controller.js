const NursingNote = require('../model/nursing_notes_model');
const { v1: uuidv1 } = require('uuid');

class NursingNotesController {

    static async create(req, res) {
        try {
            const { admission_day, created_by, observation, intervention, progress } = req.body;

            if (!admission_day || !created_by) {
                return res.status(400).json({
                    status: false,
                    message: "Missing admission_day or created_by"
                });
            }

            const note = await NursingNote.create({
                id: uuidv1(),
                admission_day,
                created_by,
                observation,
                intervention,
                progress
            });

            res.status(201).json({ status: true, data: note });
        } catch (error) {
            res.status(500).json({ status: false, message: error.message });
        }
    }

    static async getByDay(req, res) {
        try {
            const { admissionDayId } = req.params;
            const notes = await NursingNote.findByDay(admissionDayId);
            res.status(200).json({ status: true, data: notes });
        } catch (error) {
            res.status(500).json({ status: false, message: error.message });
        }
    }
}

module.exports = NursingNotesController;
