const { v1: uuidv1 } = require('uuid');
const Gateway = require('../model/gateway_model');
const GatewayUtil = require('../utils/gateway_util');

class GatewayController {
    static async add(req, res) {
        try {
            if (!req.body.name || !req.body.code) {
                return res.status(400).json({
                    success: false,
                    message: 'Name and Code are required fields.'
                });
            }

            const existingGateway = await Gateway.findByCode(req.body.code);
            if (existingGateway) {
                return res.status(400).json({
                    success: false,
                    message: 'A gateway with this code already exists.'
                });
            }

            const id = req.body.id || uuidv1();
            const data = {
                id: id,
                name: req.body.name,
                code: req.body.code,
                display_name: req.body.display_name,
                description: req.body.description,
                enabled: req.body.enabled,
                fields: req.body.fields,
                required: req.body.required
            };

            await Gateway.create(data);
            const gateway = await GatewayUtil.getGateway(id);

            res.status(200).json({
                success: true,
                data: gateway,
                message: "Gateway created successfully"
            });

        } catch (error) {
            res.status(500).json({
                success: false,
                message: error.message
            });
        }
    }

    static async update(req, res) {
        try {
            const { id } = req.params;

            const existingGateway = await GatewayUtil.getGateway(id);

            if (!existingGateway) {
                return res.status(404).json({
                    success: false,
                    message: 'Gateway not found'
                });
            }

            if (req.body.code) {
                const gatewayWithCode = await Gateway.findByCode(req.body.code);
                if (gatewayWithCode && gatewayWithCode.id !== id) {
                    return res.status(400).json({
                        success: false,
                        message: 'A gateway with this code already exists.'
                    });
                }
            }

            const updateData = {};
            if (req.body.name !== undefined) updateData.name = req.body.name;
            if (req.body.code !== undefined) updateData.code = req.body.code;
            if (req.body.display_name !== undefined) updateData.display_name = req.body.display_name;
            if (req.body.description !== undefined) updateData.description = req.body.description;
            if (req.body.enabled !== undefined) updateData.enabled = req.body.enabled;
            if (req.body.fields !== undefined) updateData.fields = req.body.fields;
            if (req.body.required !== undefined) updateData.required = req.body.required;

            GatewayUtil.invalidateCache(id);
            await Gateway.update(id, updateData);
            const updatedGateway = await GatewayUtil.getGateway(id);

            res.status(200).json({
                success: true,
                data: updatedGateway,
                message: "Gateway updated successfully"
            });

        } catch (error) {
            res.status(500).json({
                success: false,
                message: error.message
            });
        }
    }

    static async getAll(req, res) {
        try {
            const gateways = await Gateway.findAll();
            res.status(200).json({
                success: true,
                data: gateways
            });
        } catch (error) {
            res.status(500).json({
                success: false,
                message: error.message
            });
        }
    }

    static async getById(req, res) {
        try {
            const { id } = req.params;
            const gateway = await GatewayUtil.getGateway(id);

            if (!gateway) {
                return res.status(404).json({
                    success: false,
                    message: 'Gateway not found'
                });
            }

            res.status(200).json({
                success: true,
                data: gateway,
                message: "Gateway fetched successfully"
            });

        } catch (error) {
            res.status(500).json({
                success: false,
                message: error.message
            });
        }
    }

    static async delete(req, res) {
        try {
            const { id } = req.params;

            const gateway = await GatewayUtil.getGateway(id);

            if (!gateway) {
                return res.status(404).json({
                    success: false,
                    message: 'Gateway not found'
                });
            }

            GatewayUtil.invalidateCache(id);
            await Gateway.remove(id);

            res.status(200).json({
                success: true,
                message: "Gateway removed successfully"
            });

        } catch (error) {
            res.status(500).json({
                success: false,
                message: error.message
            });
        }
    }
}

module.exports = GatewayController;