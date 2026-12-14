const Bed = require('../model/bed_model');
const BedUtils = require('../utils/bed_utils');
const { v1: uuidv1 } = require('uuid');

class BedController {

    static async createBed(req, res) {
        try {
            const { ward, number, status } = req.body;

            if (!ward || !number) {
                return res.status(400).json({
                    status: false,
                    message: "Missing required fields (ward, number)"
                });
            }

            const existing = await Bed.findByWardAndNumber(ward, number);
            if (existing) {
                return res.status(409).json({
                    status: false,
                    message: "Bed number already exists in this ward"
                });
            }

            const id = uuidv1();
            const rawBed = await Bed.create({
                id, ward, number, status
            });

            const populatedBed = await BedUtils.populate(rawBed);

            if (global.io) global.io.emit('bed_created', populatedBed);

            res.status(201).json({
                status: true,
                message: "Bed created successfully",
                data: populatedBed
            });
        } catch (error) {
            console.error("Error createBed:", error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getAllBeds(req, res) {
        try {
            const rawBeds = await Bed.getAll();
            const populatedBeds = await BedUtils.populate(rawBeds);

            res.status(200).json({
                status: true,
                data: populatedBeds
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getBedById(req, res) {
        try {
            const { id } = req.params;
            const rawBed = await Bed.findById(id);

            if (!rawBed) {
                return res.status(404).json({
                    status: false,
                    message: "Bed not found"
                });
            }

            const populatedBed = await BedUtils.populate(rawBed);

            res.status(200).json({
                status: true,
                data: populatedBed
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getBedsByWard(req, res) {
        try {
            const { wardId } = req.params;
            const rawBeds = await Bed.findByWardId(wardId);
            const populatedBeds = await BedUtils.populate(rawBeds);

            res.status(200).json({
                status: true,
                data: populatedBeds
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async updateBed(req, res) {
        try {
            const { id } = req.params;
            const updates = req.body;

            const existing = await Bed.findById(id);
            if (!existing) {
                return res.status(404).json({
                    status: false,
                    message: "Bed not found"
                });
            }

            if (updates.number && updates.number !== existing.number) {
                const conflict = await Bed.findByWardAndNumber(existing.ward, updates.number);
                if (conflict) {
                    return res.status(409).json({
                        status: false,
                        message: "Bed number already exists in this ward"
                    });
                }
            }

            const rawUpdated = await Bed.update(id, updates);
            const populatedUpdated = await BedUtils.populate(rawUpdated);

            if (global.io) global.io.emit('bed_updated', populatedUpdated);

            res.status(200).json({
                status: true,
                message: "Bed updated successfully",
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

    static async deleteBed(req, res) {
        try {
            const { id } = req.params;
            const result = await Bed.delete(id);

            if (result.rowCount === 0) {
                return res.status(404).json({
                    status: false,
                    message: "Bed not found"
                });
            }

            if (global.io) global.io.emit('bed_deleted', { id });

            res.status(200).json({
                status: true,
                message: "Bed deleted successfully"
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

module.exports = BedController;