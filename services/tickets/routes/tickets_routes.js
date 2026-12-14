const express = require('express');
const router = express.Router();
const TicketController = require('../controller/tickets_controller');

router.post('/', TicketController.createTicket);
router.get('/', TicketController.getAllTickets);
router.get('/:id', TicketController.getTicketById);
router.get('/triage/:triageId', TicketController.getTicketsByTriage);
router.put('/:id', TicketController.updateTicket);
router.delete('/:id', TicketController.deleteTicket);

module.exports = router;