const Catalog = require("../../catalog/model/catalog_model");

class WardUtils {
    static async populate(data) {
        if (!data) return null;

        if (Array.isArray(data)) {
            return await Promise.all(data.map((item) => this._populateSingle(item)));
        }

        return await this._populateSingle(data);
    }

    static _safeParseJson(value) {
        if (!value) return [];
        if (Array.isArray(value)) return value;

        // in case pg returns jsonb as string sometimes
        if (typeof value === "string") {
            try {
                const parsed = JSON.parse(value);
                return Array.isArray(parsed) ? parsed : [];
            } catch {
                return [];
            }
        }

        return [];
    }

    static async _populateSingle(ward) {
        try {
            // ✅ new JSONB field: wards.catalog_items
            const rawItems = this._safeParseJson(ward.catalog_items);
            const hasMulti = Array.isArray(rawItems) && rawItems.length > 0;

            // --- MULTI MODE ---
            if (hasMulti) {
                // expected: [{ catalog_id, kind }]
                const out = [];

                for (const it of rawItems) {
                    const catalogId = String(it?.catalog_id || "").trim();
                    if (!catalogId) continue;

                    const cat = await Catalog.findById(catalogId);

                    out.push({
                        kind: String(it?.kind || "ward_charge").toLowerCase(),
                        catalog: cat || null,
                    });
                }

                return {
                    ...ward,
                    catalog: null, // ✅ avoid confusion (legacy single)
                    catalog_items: out, // ✅ populated
                };
            }

            // --- LEGACY SINGLE MODE ---
            // ward.catalog is UUID FK → catalog(id)
            if (ward.catalog) {
                const catalogData = await Catalog.findById(ward.catalog);

                return {
                    ...ward,
                    catalog: catalogData || null,
                    catalog_items: [], // ✅ normalized
                };
            }

            // no catalog linkage
            return {
                ...ward,
                catalog: null,
                catalog_items: [],
            };
        } catch (error) {
            console.error("Error populating ward data:", error);

            // keep response stable
            return {
                ...ward,
                catalog: ward.catalog || null,
                catalog_items: this._safeParseJson(ward.catalog_items),
            };
        }
    }
}

module.exports = WardUtils;
