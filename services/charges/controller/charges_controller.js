const Charge = require('../model/charges_model');
const ChargeUtils = require('../utils/charges_utils');
const Catalog = require('../../catalog/model/catalog_model');
const { v1: uuidv1 } = require('uuid');

class ChargeController {

    static async createCharge(req, res) {
        try {
            const { catalog, admission, charged_at, amount, performed_by } = req.body;

            if (!catalog || !admission || !performed_by) {
                return res.status(400).json({
                    status: false,
                    message: "Missing required fields (catalog, admission, performed_by)"
                });
            }

            let finalAmount = amount;

            if (finalAmount === undefined) {
                const catalogItem = await Catalog.findById(catalog);
                if (!catalogItem) {
                    return res.status(404).json({
                        status: false,
                        message: "Catalog item not found"
                    });
                }
                finalAmount = catalogItem.unit_price;
            }

            const id = uuidv1();
            const rawCharge = await Charge.create({
                id, catalog, admission, charged_at, amount: finalAmount, performed_by
            });

            const populatedCharge = await ChargeUtils.populate(rawCharge);

            if (global.io) global.io.emit('charge_created', populatedCharge);

            res.status(201).json({
                status: true,
                message: "Charge added successfully",
                data: populatedCharge
            });
        } catch (error) {
            console.error("Error createCharge:", error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getAllCharges(req, res) {
        try {
            const rawCharges = await Charge.getAll();
            const populatedCharges = await ChargeUtils.populate(rawCharges);
            res.status(200).json({ status: true, data: populatedCharges });
        } catch (error) {
            console.error(error);
            res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async getChargeById(req, res) {
        try {
            const { id } = req.params;
            const rawCharge = await Charge.findById(id);

            if (!rawCharge) {
                return res.status(404).json({ status: false, message: "Charge not found" });
            }

            const populatedCharge = await ChargeUtils.populate(rawCharge);
            res.status(200).json({ status: true, data: populatedCharge });
        } catch (error) {
            console.error(error);
            res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async getChargesByAdmission(req, res) {
        try {
            const { admissionId } = req.params;
            const rawCharges = await Charge.findByAdmissionId(admissionId);
            const populatedCharges = await ChargeUtils.populate(rawCharges);
            res.status(200).json({ status: true, data: populatedCharges });
        } catch (error) {
            console.error(error);
            res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async updateCharge(req, res) {
        try {
            const { id } = req.params;
            const updates = req.body;

            const existing = await Charge.findById(id);
            if (!existing) return res.status(404).json({ status: false, message: "Charge not found" });

            const rawUpdated = await Charge.update(id, updates);
            const populatedUpdated = await ChargeUtils.populate(rawUpdated);

            if (global.io) global.io.emit('charge_updated', populatedUpdated);

            res.status(200).json({
                status: true,
                message: "Charge updated successfully",
                data: populatedUpdated
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async deleteCharge(req, res) {
        try {
            const { id } = req.params;
            const result = await Charge.delete(id);

            if (result.rowCount === 0) return res.status(404).json({ status: false, message: "Charge not found" });

            if (global.io) global.io.emit('charge_deleted', { id });

            res.status(200).json({ status: true, message: "Charge deleted successfully" });
        } catch (error) {
            console.error(error);
            res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }
}

module.exports = ChargeController;