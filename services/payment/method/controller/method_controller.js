const Method = require('../model/method_model');
const MethodUtil = require('../utils/method_utils');
const { v1: uuidv1 } = require('uuid');

class MethodController {

    static async createMethod(req, res) {
        try {
            const { gateway, name, is_enabled, configurations } = req.body;

            if (!gateway || !name) {
                return res.status(400).json({
                    status: false,
                    message: "Missing required fields (gateway, name)"
                });
            }

            if (configurations && !Array.isArray(configurations)) {
                return res.status(400).json({
                    status: false,
                    message: "Configurations must be a list (array) of JSON objects"
                });
            }

            const id = uuidv1();
            const rawMethod = await Method.create({
                id, gateway, name, is_enabled,
                configurations: configurations || []
            });

            const populatedMethod = await MethodUtil.populate(rawMethod);

            if (global.io) global.io.emit('payment_method_created', populatedMethod);

            res.status(201).json({
                status: true,
                message: "Payment method created successfully",
                data: populatedMethod
            });
        } catch (error) {
            console.error("Error createMethod:", error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getAllMethods(req, res) {
        try {
            const rawMethods = await Method.getAll();
            const populatedMethods = await MethodUtil.populate(rawMethods);

            res.status(200).json({
                status: true,
                data: populatedMethods
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getMethodById(req, res) {
        try {
            const { id } = req.params;
            const rawMethod = await Method.findById(id);

            if (!rawMethod) {
                return res.status(404).json({
                    status: false,
                    message: "Method not found"
                });
            }

            const populatedMethod = await MethodUtil.populate(rawMethod);

            res.status(200).json({
                status: true,
                data: populatedMethod
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getMethodsByGateway(req, res) {
        try {
            const { gatewayId } = req.params;
            const rawMethods = await Method.findByGatewayId(gatewayId);
            const populatedMethods = await MethodUtil.populate(rawMethods);

            res.status(200).json({
                status: true,
                data: populatedMethods
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async updateMethod(req, res) {
        try {
            const { id } = req.params;
            const updates = req.body;

            const existing = await Method.findById(id);
            if (!existing) {
                return res.status(404).json({
                    status: false,
                    message: "Method not found"
                });
            }

            const rawUpdated = await Method.update(id, updates);
            const populatedUpdated = await MethodUtil.populate(rawUpdated);

            if (global.io) global.io.emit('payment_method_updated', populatedUpdated);

            res.status(200).json({
                status: true,
                message: "Payment method updated successfully",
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

    static async deleteMethod(req, res) {
        try {
            const { id } = req.params;
            const result = await Method.delete(id);

            if (result.rowCount === 0) {
                return res.status(404).json({
                    status: false,
                    message: "Method not found"
                });
            }

            if (global.io) global.io.emit('payment_method_deleted', { id });

            res.status(200).json({
                status: true,
                message: "Payment method deleted successfully"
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

module.exports = MethodController;