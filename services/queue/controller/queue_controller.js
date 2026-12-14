const Queue = require('../model/queue_model');
const QueueUtils = require('../util/queue_util');
const { v1: uuidv1 } = require('uuid');

class QueueController {

    static async createQueueItem(req, res) {
        try {
            const { ticket, action, performed_by } = req.body;

            if (!ticket || !action || !performed_by) {
                return res.status(400).json({
                    status: false,
                    message: "Missing required fields (ticket, action, performed_by)"
                });
            }

            const id = uuidv1();
            const rawQueue = await Queue.create({
                id, ticket, action, performed_by
            });

            const populatedQueue = await QueueUtils.populate(rawQueue);

            if (global.io) global.io.emit('queue_action_created', populatedQueue);

            res.status(201).json({
                status: true,
                message: "Queue action recorded successfully",
                data: populatedQueue
            });
        } catch (error) {
            console.error("Error createQueueItem:", error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getAllQueueItems(req, res) {
        try {
            const rawItems = await Queue.getAll();
            const populatedItems = await QueueUtils.populate(rawItems);

            res.status(200).json({
                status: true,
                data: populatedItems
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getQueueItemById(req, res) {
        try {
            const { id } = req.params;
            const rawItem = await Queue.findById(id);

            if (!rawItem) {
                return res.status(404).json({
                    status: false,
                    message: "Queue item not found"
                });
            }

            const populatedItem = await QueueUtils.populate(rawItem);

            res.status(200).json({
                status: true,
                data: populatedItem
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getQueueItemsByTicket(req, res) {
        try {
            const { ticketId } = req.params;
            const rawItems = await Queue.findByTicketId(ticketId);
            const populatedItems = await QueueUtils.populate(rawItems);

            res.status(200).json({
                status: true,
                data: populatedItems
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async updateQueueItem(req, res) {
        try {
            const { id } = req.params;
            const updates = req.body;

            const existing = await Queue.findById(id);
            if (!existing) {
                return res.status(404).json({
                    status: false,
                    message: "Queue item not found"
                });
            }

            const rawUpdated = await Queue.update(id, updates);
            const populatedUpdated = await QueueUtils.populate(rawUpdated);

            if (global.io) global.io.emit('queue_action_updated', populatedUpdated);

            res.status(200).json({
                status: true,
                message: "Queue action updated successfully",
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

    static async deleteQueueItem(req, res) {
        try {
            const { id } = req.params;
            const result = await Queue.delete(id);

            if (result.rowCount === 0) {
                return res.status(404).json({
                    status: false,
                    message: "Queue item not found"
                });
            }

            if (global.io) global.io.emit('queue_action_deleted', { id });

            res.status(200).json({
                status: true,
                message: "Queue action deleted successfully"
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

module.exports = QueueController;