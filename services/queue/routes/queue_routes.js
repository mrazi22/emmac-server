const express = require('express');
const router = express.Router();
const QueueController = require('../controller/queue_controller');

router.post('/', QueueController.createQueueItem);
router.get('/', QueueController.getAllQueueItems);
router.get('/:id', QueueController.getQueueItemById);
router.get('/ticket/:ticketId', QueueController.getQueueItemsByTicket);
router.put('/:id', QueueController.updateQueueItem);
router.delete('/:id', QueueController.deleteQueueItem);

module.exports = router;