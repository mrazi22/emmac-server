const express = require('express');
const router = express.Router();
const VisitController = require('../controller/visit_controller');

router.post('/', VisitController.createVisit);
router.get('/', VisitController.getAllVisits);
router.get('/:id', VisitController.getVisitById);
router.put('/:id', VisitController.updateVisit);
router.delete('/:id', VisitController.deleteVisit);

module.exports = router;