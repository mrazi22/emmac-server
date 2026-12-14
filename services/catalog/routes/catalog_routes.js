const express = require('express');
const router = express.Router();
const { requirePermission, requireAdmin } = require('../../../middleware/auth');
const CatalogController = require('../controller/catalog_controller');

router.post('/', requirePermission('catalog.create'), CatalogController.createItem);
router.get('/', CatalogController.getAllItems);
router.get("/code/:code", CatalogController.getItemByCode);

// ✅ stock movement (add)
router.post("/:id/stock/increase", requirePermission('catalog.edit','pharmacy.manage.create_order'), CatalogController.increaseStock);
router.post("/:id/stock/decrease", requirePermission('catalog.edit','pharmacy.manage.create_order'), CatalogController.decreaseStock);

router.get('/:id', CatalogController.getItemById);
router.put('/:id', requirePermission('catalog.edit'), CatalogController.updateItem);
router.delete('/:id', requireAdmin, CatalogController.deleteItem);

module.exports = router;