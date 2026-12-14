const Ward = require("../model/ward_model");
const WardUtils = require("../utils/ward_utils");
const Catalog = require("../../catalog/model/catalog_model"); // ✅ for validation
const { v1: uuidv1 } = require("uuid");

const ALLOWED_KINDS = ["ward_charge", "bed_charge", "nursing_charge", "icu_charge"];

function normalizeCatalogItems(raw) {
    if (!raw) return [];
    if (!Array.isArray(raw)) throw new Error("catalog_items must be an array");

    return raw.map((x) => {
        const catalog_id = String(x?.catalog_id || "").trim();
        const kind = String(x?.kind || "ward_charge").trim().toLowerCase();

        if (!catalog_id) throw new Error("Each catalog_items entry must include catalog_id");
        if (!ALLOWED_KINDS.includes(kind)) throw new Error(`Invalid kind: ${kind}`);

        return { catalog_id, kind };
    });
}

async function validateCatalogIds(items) {
    if (!items.length) return;

    // fetch all ids from db
    const ids = [...new Set(items.map((x) => x.catalog_id))];

    // you don't currently have a bulk method, so do best-effort:
    // (Better: add Catalog.findByIds(ids) in model)
    const found = [];
    for (const id of ids) {
        const row = await Catalog.findById(id);
        if (row) found.push(row.id);
    }

    const foundSet = new Set(found);
    const missing = ids.filter((id) => !foundSet.has(id));
    if (missing.length) throw new Error(`Invalid catalog IDs: ${missing.join(", ")}`);
}

class WardController {
    static async createWard(req, res) {
        try {
            const { name, catalog, active } = req.body;

            if (!name) {
                return res.status(400).json({ status: false, message: "Missing required field (name)" });
            }

            // ✅ accept new field
            let catalog_items = [];
            try {
                catalog_items = normalizeCatalogItems(req.body.catalog_items);
            } catch (e) {
                return res.status(400).json({ status: false, message: e.message });
            }

            // ✅ require at least 1 catalog item (recommended)
            if (!catalog_items.length && !catalog) {
                return res.status(400).json({
                    status: false,
                    message: "Select at least one catalog item (ward/bed charge).",
                });
            }

            // ✅ validate catalog_items ids exist
            try {
                await validateCatalogIds(catalog_items);
            } catch (e) {
                return res.status(400).json({ status: false, message: e.message });
            }

            const id = uuidv1();
            const rawWard = await Ward.create({
                id,
                name,
                catalog: catalog || null, // legacy
                catalog_items,
                active,
            });

            const populatedWard = await WardUtils.populate(rawWard);

            if (global.io) global.io.emit("ward_created", populatedWard);

            return res.status(201).json({
                status: true,
                message: "Ward created successfully",
                data: populatedWard,
            });
        } catch (error) {
            console.error("Error createWard:", error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    static async getAllWards(req, res) {
        try {
            const rawWards = await Ward.getAll();
            const populatedWards = await WardUtils.populate(rawWards);

            return res.status(200).json({ status: true, data: populatedWards });
        } catch (error) {
            console.error(error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    static async getWardById(req, res) {
        try {
            const { id } = req.params;
            const rawWard = await Ward.findById(id);

            if (!rawWard) {
                return res.status(404).json({ status: false, message: "Ward not found" });
            }

            const populatedWard = await WardUtils.populate(rawWard);

            return res.status(200).json({ status: true, data: populatedWard });
        } catch (error) {
            console.error(error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    static async updateWard(req, res) {
        try {
            const { id } = req.params;
            const updates = { ...req.body };

            const existing = await Ward.findById(id);
            if (!existing) {
                return res.status(404).json({ status: false, message: "Ward not found" });
            }

            // ✅ validate catalog_items if present
            if (updates.catalog_items !== undefined) {
                let normalized = [];
                try {
                    normalized = normalizeCatalogItems(updates.catalog_items);
                } catch (e) {
                    return res.status(400).json({ status: false, message: e.message });
                }

                try {
                    await validateCatalogIds(normalized);
                } catch (e) {
                    return res.status(400).json({ status: false, message: e.message });
                }

                updates.catalog_items = normalized;
            }

            const rawUpdated = await Ward.update(id, updates);
            const populatedUpdated = await WardUtils.populate(rawUpdated);

            if (global.io) global.io.emit("ward_updated", populatedUpdated);

            return res.status(200).json({
                status: true,
                message: "Ward updated successfully",
                data: populatedUpdated,
            });
        } catch (error) {
            console.error(error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    static async deleteWard(req, res) {
        try {
            const { id } = req.params;
            const result = await Ward.delete(id);

            if (result.rowCount === 0) {
                return res.status(404).json({ status: false, message: "Ward not found" });
            }

            if (global.io) global.io.emit("ward_deleted", { id });

            return res.status(200).json({ status: true, message: "Ward deleted successfully" });
        } catch (error) {
            console.error(error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }
}

module.exports = WardController;
