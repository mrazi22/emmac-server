const Ticket = require('../model/tickets_model');
const TicketUtils = require('../utils/tickets_utils');
const { v1: uuidv1 } = require('uuid');
const Triage = require('../../triage/model/triage_model');

class TicketController {

    static async createTicket(req, res) {
        try {
            const { triage, ticket_no, status, priority, department, picked_by } = req.body;

            if (!triage || !ticket_no || !department) {
                return res.status(400).json({
                    status: false,
                    message: "Missing required fields (triage, ticket_no, department)"
                });
            }

            const existingTriage = await Triage.findById(triage);
            if (!existingTriage) {
                return res.status(400).json({
                    status: false,
                    message: 'Triage record was not found'
                });
            }

            const id = uuidv1();

            const picked_at = picked_by ? new Date() : null;

            const rawTicket = await Ticket.create({
                id, triage, ticket_no, status, priority, department, picked_by, picked_at
            });

            const populatedTicket = await TicketUtils.populate(rawTicket);

            if (global.io) global.io.emit('ticket_created', populatedTicket);

            res.status(201).json({
                status: true,
                message: "Ticket created successfully",
                data: populatedTicket
            });
        } catch (error) {
            console.error("Error createTicket:", error);
            if (error.code === '23505') {
                return res.status(409).json({
                    status: false,
                    message: "Ticket number already exists"
                });
            }
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getAllTickets(req, res) {
        try {
            const rawTickets = await Ticket.getAll();
            const populatedTickets = await TicketUtils.populate(rawTickets);
            res.status(200).json({
                status: true,
                data: populatedTickets
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getTicketById(req, res) {
        try {
            const { id } = req.params;
            const rawTicket = await Ticket.findById(id);

            if (!rawTicket) {
                return res.status(404).json({
                    status: false,
                    message: "Ticket not found"
                });
            }

            const populatedTicket = await TicketUtils.populate(rawTicket);
            res.status(200).json({
                status: true,
                data: populatedTicket
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getTicketsByTriage(req, res) {
        try {
            const { triageId } = req.params;
            const rawTickets = await Ticket.findByTriageId(triageId);
            const populatedTickets = await TicketUtils.populate(rawTickets);
            res.status(200).json({
                status: true,
                data: populatedTickets
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async updateTicket(req, res) {
        try {
            const { id } = req.params;
            const updates = req.body;

            const existing = await Ticket.findById(id);
            if (!existing) return res.status(404).json({
                status: false,
                message: "Ticket not found"
            });

            if (updates.picked_by && !existing.picked_by) {
                updates.picked_at = new Date();
            }

            const rawUpdated = await Ticket.update(id, updates);
            const populatedUpdated = await TicketUtils.populate(rawUpdated);

            if (global.io) global.io.emit('ticket_updated', populatedUpdated);

            res.status(200).json({
                status: true,
                message: "Ticket updated successfully",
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

    static async deleteTicket(req, res) {
        try {
            const { id } = req.params;
            const result = await Ticket.delete(id);

            if (result.rowCount === 0) return res.status(404).json({
                status: false,
                message: "Ticket not found"
            });

            if (global.io) global.io.emit('ticket_deleted', { id });

            res.status(200).json({
                status: true,
                message: "Ticket deleted successfully"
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

module.exports = TicketController;