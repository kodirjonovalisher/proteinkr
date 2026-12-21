import dotenv from "dotenv";
dotenv.config();

import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import ProductModel from "./schema/Product.model";
import {
    ProductCollection,
    ProductSize,
    ProductStatus,
    ProductWeight,
} from "./libs/enums/product.enum";

/**
 * Starter catalogue for the store.
 *
 *   npm run seed         add the products from seed/products.json (safe to run again)
 *   npm run seed:check   only check the file and the photos, does not touch the database
 *
 * A product goes live (PROCESS) when a photo named seed/images/<slug>.png (or .jpg, .jpeg, .webp)
 * exists. Without a photo it is saved as PAUSE, so it stays hidden from the store.
 * Running it again resets these products to the values in the file.
 */

interface SeedProduct {
    slug: string;
    name: string;
    collection: string;
    size: string;
    weight: number;
    price: number;
    stock: number;
    description: string;
}

const ROOT = path.join(__dirname, "..");
const SEED_DIR = path.join(ROOT, "seed");
const IMAGE_DIR = path.join(SEED_DIR, "images");
const UPLOAD_DIR = path.join(ROOT, "uploads", "products");
const IMAGE_EXT = [".png", ".jpg", ".jpeg", ".webp"];

const COLLECTIONS: string[] = Object.values(ProductCollection);
const SIZES: string[] = Object.values(ProductSize);
const WEIGHTS: number[] = Object.values(ProductWeight).filter(
    (v): v is number => typeof v === "number"
);

function findImage(slug: string): string | null {
    for (const ext of IMAGE_EXT) {
        const file = path.join(IMAGE_DIR, slug + ext);
        if (fs.existsSync(file)) return file;
    }
    return null;
}

function validate(list: SeedProduct[]): string[] {
    const problems: string[] = [];
    const slugs = new Set<string>();
    const names = new Set<string>();
    list.forEach((p, i) => {
        const at = `#${i + 1} ${p.slug ?? "(no slug)"}`;
        if (!p.slug || !/^[a-z0-9-]+$/.test(p.slug)) problems.push(`${at}: slug must be lowercase letters, digits and dashes`);
        if (slugs.has(p.slug)) problems.push(`${at}: slug is used twice`);
        slugs.add(p.slug);
        if (!p.name) problems.push(`${at}: name is missing`);
        const key = `${p.name}|${p.size}|${p.weight}`;
        if (names.has(key)) problems.push(`${at}: same name, size and weight as another product`);
        names.add(key);
        if (!COLLECTIONS.includes(p.collection)) problems.push(`${at}: unknown collection "${p.collection}"`);
        if (!SIZES.includes(p.size)) problems.push(`${at}: unknown size "${p.size}"`);
        if (!WEIGHTS.includes(p.weight)) problems.push(`${at}: weight ${p.weight} is not one of ${WEIGHTS.join(", ")}`);
        if (!Number.isInteger(p.price) || p.price <= 0) problems.push(`${at}: price must be a whole number of won`);
        if (!Number.isInteger(p.stock) || p.stock < 0) problems.push(`${at}: stock must be 0 or more`);
    });
    return problems;
}

function copyImage(slug: string, from: string): string {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const file = `seed-${slug}${path.extname(from).toLowerCase()}`;
    fs.copyFileSync(from, path.join(UPLOAD_DIR, file));
    // same format the admin upload stores: "uploads/products/<file>"
    return `uploads/products/${file}`;
}

async function main() {
    const dryRun = process.argv.includes("--dry-run");
    const list: SeedProduct[] = JSON.parse(
        fs.readFileSync(path.join(SEED_DIR, "products.json"), "utf8")
    );

    const problems = validate(list);
    if (problems.length) {
        console.error("seed/products.json has problems:");
        problems.forEach((p) => console.error("  - " + p));
        process.exit(1);
    }

    const rows = list.map((p) => ({ p, image: findImage(p.slug) }));
    const live = rows.filter((r) => r.image).length;

    console.table(
        rows.map(({ p, image }) => ({
            product: p.name.length > 52 ? p.name.slice(0, 51) + "…" : p.name,
            type: p.collection,
            price: "₩" + p.price.toLocaleString("en-US"),
            stock: p.stock,
            photo: image ? "yes" : "no",
            status: image ? ProductStatus.PROCESS : ProductStatus.PAUSE,
        }))
    );
    console.log(`${list.length} products, ${live} with a photo (live), ${list.length - live} without (paused).`);

    if (dryRun) {
        console.log("Check only: nothing was written.");
        return;
    }

    if (!process.env.MONGO_URL) {
        console.error("MONGO_URL is not set. Fill in .env first.");
        process.exit(1);
    }
    await mongoose.connect(process.env.MONGO_URL);

    let created = 0;
    let updated = 0;
    for (const { p, image } of rows) {
        const productImages = image ? [copyImage(p.slug, image)] : [];
        const res = await ProductModel.updateOne(
            { productName: p.name, productSize: p.size, productWeight: p.weight },
            {
                $set: {
                    productStatus: image ? ProductStatus.PROCESS : ProductStatus.PAUSE,
                    productCollection: p.collection,
                    productPrice: p.price,
                    productLeftCount: p.stock,
                    productDesc: p.description,
                    productImages,
                },
                $setOnInsert: { productViews: 0 },
            },
            { upsert: true, runValidators: true }
        );
        if (res.upsertedCount) created++;
        else updated++;
    }

    console.log(`Done. ${created} created, ${updated} updated.`);
    await mongoose.disconnect();
}

main().catch(async (err) => {
    console.error("Seed failed:", err);
    await mongoose.disconnect().catch(() => undefined);
    process.exit(1);
});
