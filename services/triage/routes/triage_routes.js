const express = require('express');
const router = express.Router();
const TriageController = require('../controller/triage_controller');

router.post('/', TriageController.createTriage);
router.get('/', TriageController.getAllTriage);
router.get('/:id', TriageController.getTriageById);
router.get('/visit/:visitId', TriageController.getTriageByVisit);
router.put('/:id', TriageController.updateTriage);
router.delete('/:id', TriageController.deleteTriage);

module.exports = router;