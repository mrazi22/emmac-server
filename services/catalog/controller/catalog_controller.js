const Catalog = require("../model/catalog_model");
const { v1: uuidv1 } = require("uuid");

// ✅ Categories where stock is tracked
const STOCK_CATEGORIES = new Set(["pharmacy_drug", "pharmacy_supply","pharmacy_internal"]);

const isStockItem = (category) =>
    STOCK_CATEGORIES.has(String(category || "").trim().toLowerCase());

const normalizeCode = (code) => String(code || "").trim().toUpperCase();
const normalizeText = (s) => String(s || "").trim();

const toNumber = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : NaN;
};

class CatalogController {
    static async createItem(req, res) {
        try {
            const { code, name, category, unit_price, active, quantity } = req.body;

            if (!code || !name || !category || unit_price === undefined) {
                return res.status(400).json({
                    status: false,
                    message: "Missing required fields (code, name, category, unit_price)",
                });
            }

            const normCode = normalizeCode(code);
            const normName = normalizeText(name);
            const normCategory = normalizeText(category);

            const price = toNumber(unit_price);
            if (!Number.isFinite(price) || price <= 0) {
                return res.status(400).json({
                    status: false,
                    message: "unit_price must be a number > 0",
                });
            }

            const existing = await Catalog.findByCode(normCode);
            if (existing) {
                return res.status(409).json({
                    status: false,
                    message: "Item with this code already exists",
                });
            }

            const stock = isStockItem(normCategory);

            // ✅ Only stock items get quantity
            let qty = null;
            if (stock) {
                qty = quantity === undefined || quantity === null ? 0 : Number(quantity);
                if (!Number.isFinite(qty) || qty < 0) {
                    return res.status(400).json({
                        status: false,
                        message: "quantity must be a number >= 0 for stock items",
                    });
                }
                qty = Math.floor(qty);
            }

            const id = uuidv1();
            const newItem = await Catalog.create({
                id,
                code: normCode,
                name: normName,
                category: normCategory,
                unit_price: price,
                active: active !== undefined ? !!active : true,
                quantity: qty, // null for services
            });

            if (global.io) global.io.emit("catalog_item_created", newItem);

            return res.status(201).json({
                status: true,
                message: "Catalog item created successfully",
                data: newItem,
            });
        } catch (error) {
            console.error("Error createItem:", error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    static async getAllItems(req, res) {
        try {
            const { category } = req.query;
            let items;

            if (category) items = await Catalog.getByCategory(String(category));
            else items = await Catalog.getAll();

            return res.status(200).json({
                status: true,
                data: items,
            });
        } catch (error) {
            console.error(error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    static async getItemById(req, res) {
        try {
            const { id } = req.params;
            const item = await Catalog.findById(id);

            if (!item) {
                return res.status(404).json({
                    status: false,
                    message: "Item not found",
                });
            }

            return res.status(200).json({
                status: true,
                data: item,
            });
        } catch (error) {
            console.error(error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    static async getItemByCode(req, res) {
        try {
            const code = normalizeCode(req.params.code);

            if (!code) {
                return res.status(400).json({
                    status: false,
                    message: "Catalog code is required",
                    data: null,
                });
            }

            const item = await Catalog.findByCode(code);

            if (!item) {
                return res.status(404).json({
                    status: false,
                    message: "Item not found",
                    data: null,
                });
            }

            return res.status(200).json({
                status: true,
                data: item,
            });
        } catch (error) {
            console.error("getItemByCode error:", error);
            return res.status(500).json({
                status: false,
                message: "Internal Server Error",
            });
        }
    }

    static async updateItem(req, res) {
        try {
            const { id } = req.params;
            const updates = { ...req.body };

            const existing = await Catalog.findById(id);
            if (!existing) {
                return res.status(404).json({
                    status: false,
                    message: "Item not found",
                });
            }

            // normalize code if present
            if (updates.code !== undefined) updates.code = normalizeCode(updates.code);
            if (updates.name !== undefined) updates.name = normalizeText(updates.name);
            if (updates.category !== undefined) updates.category = normalizeText(updates.category);

            // code uniqueness
            if (updates.code && updates.code !== existing.code) {
                const conflict = await Catalog.findByCode(updates.code);
                if (conflict) {
                    return res.status(409).json({
                        status: false,
                        message: "Code already in use by another item",
                    });
                }
            }

            // validate unit_price if present
            if (updates.unit_price !== undefined) {
                const p = toNumber(updates.unit_price);
                if (!Number.isFinite(p) || p <= 0) {
                    return res.status(400).json({
                        status: false,
                        message: "unit_price must be a number > 0",
                    });
                }
                updates.unit_price = p;
            }

            // ✅ quantity rules
            const categoryForRules = updates.category ?? existing.category;
            const stock = isStockItem(categoryForRules);

            if (!stock) {
                // service item => always NULL
                if (updates.quantity !== undefined) updates.quantity = null;
                if (updates.category !== undefined) updates.quantity = null; // if changed to service, wipe
            } else {
                // stock item => validate quantity if provided
                if (updates.quantity !== undefined) {
                    const q = Number(updates.quantity);
                    if (!Number.isFinite(q) || q < 0) {
                        return res.status(400).json({
                            status: false,
                            message: "quantity must be a number >= 0 for stock items",
                        });
                    }
                    updates.quantity = Math.floor(q);
                }
            }

            const updatedItem = await Catalog.update(id, updates);

            if (global.io) global.io.emit("catalog_item_updated", updatedItem);

            return res.status(200).json({
                status: true,
                message: "Catalog item updated successfully",
                data: updatedItem,
            });
        } catch (error) {
            console.error(error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    static async deleteItem(req, res) {
        try {
            const { id } = req.params;
            const result = await Catalog.delete(id);

            if (result.rowCount === 0) {
                return res.status(404).json({
                    status: false,
                    message: "Item not found",
                });
            }

            if (global.io) global.io.emit("catalog_item_deleted", { id });

            return res.status(200).json({
                status: true,
                message: "Catalog item deleted successfully",
            });
        } catch (error) {
            console.error(error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    static async increaseStock(req, res) {
        try {
            const { id } = req.params;
            const { amount } = req.body;

            const existing = await Catalog.findById(id);
            if (!existing) {
                return res.status(404).json({ status: false, message: "Item not found" });
            }

            // must be stock item
            if (!existing.category || !isStockItem(existing.category) || existing.quantity === null) {
                return res.status(400).json({
                    status: false,
                    message: "Stock movement is only allowed for pharmacy_drug/pharmacy_supply items",
                });
            }

            const amt = Number(amount);
            if (!Number.isFinite(amt) || amt <= 0) {
                return res.status(400).json({ status: false, message: "amount must be a number > 0" });
            }

            const updated = await Catalog.increaseQuantity(id, Math.floor(amt));
            if (!updated) {
                return res.status(400).json({ status: false, message: "Unable to increase stock" });
            }

            if (global.io) global.io.emit("catalog_stock_increased", { id, amount: Math.floor(amt), item: updated });

            return res.status(200).json({
                status: true,
                message: "Stock increased successfully",
                data: updated,
            });
        } catch (error) {
            console.error("increaseStock error:", error);
            return res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async decreaseStock(req, res) {
        try {
            const {id} = req.params;
            const {amount} = req.body;

            const existing = await Catalog.findById(id);
            if (!existing) {
                return res.status(404).json({status: false, message: "Item not found"});
            }

            // must be stock item
            if (!existing.category || !isStockItem(existing.category) || existing.quantity === null) {
                return res.status(400).json({
                    status: false,
                    message: "Stock movement is only allowed for pharmacy_drug/pharmacy_supply items",
                });
            }

            const amt = Number(amount);
            if (!Number.isFinite(amt) || amt <= 0) {
                return res.status(400).json({status: false, message: "amount must be a number > 0"});
            }

            const updated = await Catalog.decreaseQuantity(id, Math.floor(amt));
            if (!updated) {
                return res.status(409).json({
                    status: false,
                    message: "Insufficient stock (cannot go below zero)",
                });
            }

            if (global.io) global.io.emit("catalog_stock_decreased", {id, amount: Math.floor(amt), item: updated});

            return res.status(200).json({
                status: true,
                message: "Stock decreased successfully",
                data: updated,
            });
        } catch (error) {
            console.error("decreaseStock error:", error);
            return res.status(500).json({status: false, message: error.message || "Internal Server Error"});
        }
    }


}

module.exports = CatalogController;
