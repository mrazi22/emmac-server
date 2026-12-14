const Triage = require('../model/triage_model');
const TriageUtils = require('../utils/triage_utils');
const { v1: uuidv1 } = require('uuid');

class TriageController {

    static async createTriage(req, res) {
        try {
            const {
                visit, temperature, bp_systolic, bp_diastolic, pulse,
                resp_rate, spo2, weight_kg, height_cm, chief_complaint, notes, recorded_by
            } = req.body;

            if (!visit || !recorded_by) {
                return res.status(400).json({ status: false, message: "Missing required fields (visit, recorded_by)" });
            }

            const id = uuidv1();
            const rawTriage = await Triage.create({
                id,
                visit,
                temperature,
                bp_systolic,
                bp_diastolic,
                pulse,
                resp_rate,
                spo2,
                weight_kg,
                height_cm,
                chief_complaint,
                notes,
                recorded_by
            });

            const populatedTriage = await TriageUtils.populate(rawTriage);

            if (global.io) global.io.emit('triage_created', populatedTriage);

            res.status(201).json({
                status: true,
                message: "Triage recorded successfully",
                data: populatedTriage
            });
        } catch (error) {
            console.error("Error createTriage:", error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getTriageById(req, res) {
        try {
            const { id } = req.params;
            const rawTriage = await Triage.findById(id);

            if (!rawTriage) {
                return res.status(404).json({
                    status: false,
                    message: "Triage record not found"
                });
            }

            const populatedTriage = await TriageUtils.populate(rawTriage);
            res.status(200).json({
                status: true,
                data: populatedTriage
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getTriageByVisit(req, res) {
        try {
            const { visitId } = req.params;
            const rawTriages = await Triage.findByVisitId(visitId);
            const populatedTriages = await TriageUtils.populate(rawTriages);
            res.status(200).json({
                status: true,
                data: populatedTriages
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getAllTriage(req, res) {
        try {
            const rawTriages = await Triage.getAll();

            const populatedTriages = await TriageUtils.populate(rawTriages);

            res.status(200).json({
                status: true,
                data: populatedTriages
            });
        } catch (error) {
            console.error("Error in getAllTriage:", error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async updateTriage(req, res) {
        try {
            const { id } = req.params;
            const updates = req.body;

            const existing = await Triage.findById(id);
            if (!existing) return res.status(404).json({
                status: false,
                message: "Triage record not found"
            });

            const rawUpdated = await Triage.update(id, updates);
            const populatedUpdated = await TriageUtils.populate(rawUpdated);

            if (global.io) global.io.emit('triage_updated', populatedUpdated);

            res.status(200).json({
                status: true,
                message: "Triage updated successfully",
                data: populatedUpdated
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async deleteTriage(req, res) {
        try {
            const { id } = req.params;
            const result = await Triage.delete(id);

            if (result.rowCount === 0) return res.status(404).json({
                status: false,
                message: "Triage record not found"
            });

            if (global.io) global.io.emit('triage_deleted', { id });

            res.status(200).json({
                status: true,
                message: "Triage record deleted successfully"
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }
}

module.exports = TriageController;