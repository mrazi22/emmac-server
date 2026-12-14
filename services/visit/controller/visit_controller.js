const Visit = require('../model/visit_model');
const VisitUtils = require('../utils/visit_utils');
const { v1: uuidv1 } = require('uuid');

class VisitController {

    static async createVisit(req, res) {
        try {
            const { patient, visit_number, status, created_by } = req.body;

            if (!patient || !visit_number || !created_by) {
                return res.status(400).json({ status: false, message: "Missing required fields" });
            }

            const id = uuidv1();
            const rawVisit = await Visit.create({ id, patient, visit_number, status, created_by });

            const populatedVisit = await VisitUtils.populate(rawVisit);

            if (global.io) global.io.emit('visit_created', populatedVisit);

            res.status(201).json({
                status: true,
                message: "Visit created successfully",
                data: populatedVisit
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getAllVisits(req, res) {
        try {
            const rawVisits = await Visit.getAll();

            const populatedVisits = await VisitUtils.populate(rawVisits);

            res.status(200).json({
                status: true,
                data: populatedVisits
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getVisitById(req, res) {
        try {
            const { id } = req.params;
            const rawVisit = await Visit.findById(id);

            if (!rawVisit) {
                return res.status(404).json({ status: false, message: "Visit not found" });
            }

            const populatedVisit = await VisitUtils.populate(rawVisit);
            res.status(200).json({
                status: true,
                data: populatedVisit
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async updateVisit(req, res) {
        try {
            const { id } = req.params;
            const updates = req.body;

            const existing = await Visit.findById(id);
            if (!existing) return res.status(404).json({ status: false, message: "Visit not found" });

            const rawUpdated = await Visit.update(id, updates);
            const populatedUpdated = await VisitUtils.populate(rawUpdated);

            if (global.io) global.io.emit('visit_updated', populatedUpdated);

            res.status(200).json({
                status: true,
                message: "Visit updated successfully",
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

    static async deleteVisit(req, res) {
        try {
            const { id } = req.params;
            const result = await Visit.delete(id);

            if (result.rowCount === 0) return res.status(404).json({ status: false, message: "Visit not found" });

            if (global.io) global.io.emit('visit_deleted', { id });

            res.status(200).json({
                status: true,
                message: "Visit deleted successfully"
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

module.exports = VisitController;