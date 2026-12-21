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
import { describeMembers, loadMembers, seedMembers, seedViews, validateMembers } from "./seed-members";

/**
 * Starter catalogue for the store.
 *
 *   npm run seed                   add the products from seed/products.json, the demo members
 *                                  from seed/members.json and their orders (safe to run again)
 *   npm run seed -- --no-members   products only, no demo members, orders or views
 *   npm run seed:check             only check the files and the photos, does not touch the database
 *
 * A new product goes live (PROCESS) when a photo named seed/images/<slug>.png (or .jpg, .jpeg, .webp)
 * exists. Without a photo it is saved as PAUSE, so it stays hidden from the store.
 *
 * Running it again updates name-matched products (type, price, description, amount, photo) from the file.
 * It never resets the stock or a status you changed in the admin. The only exception: a product that
 * had no photo and gets one now goes live.
 *
 * Demo members (see src/seed-members.ts): about 10 members with 2 or 3 finished orders each, and products
 * with fewer than 5 views get 5 to 15. A member that already has orders gets no new ones.
 */

interface SeedProduct {
    slug: string;
    name: string;
    collection: string;
    size: string;
    /** kg, 0 = not applicable */
    weight: number;
    /** liters, optional */
    volume?: number;
    /** capsules or softgels, optional */
    capsules?: number;
    price: number;
    stock: number;
    description: string;
}

const ROOT = path.join(__dirname, "..");
const SEED_DIR = path.join(ROOT, "seed");
const IMAGE_DIR = path.join(SEED_DIR, "images");
const UPLOAD_DIR = path.join(ROOT, "uploads", "products");
const IMAGE_EXT = [".png", ".jpg", ".jpeg", ".webp"];

/** The store was first called "Protein KR". Products saved under that name are renamed, not added a second time. */
const OLD_BRAND = "Protein KR";
const NEW_BRAND = "Nutrition KR";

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

/** Same wording the admin table uses */
function amountOf(p: SeedProduct): string {
    if (p.weight) return `${p.weight} kg`;
    if (p.volume) return `${p.volume} L`;
    if (p.capsules) return `${p.capsules} caps`;
    return "-";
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

        const volume = p.volume ?? 0;
        const capsules = p.capsules ?? 0;
        if (typeof volume !== "number" || volume < 0) problems.push(`${at}: volume must be 0 or more (liters)`);
        if (!Number.isInteger(capsules) || capsules < 0) problems.push(`${at}: capsules must be a whole number`);
        if ([p.weight, volume, capsules].filter((n) => n > 0).length > 1)
            problems.push(`${at}: use only one of weight, volume or capsules`);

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

    const withMembers = !process.argv.includes("--no-members");
    const members = withMembers ? loadMembers(SEED_DIR) : [];

    const problems = [...validate(list), ...validateMembers(members)];
    if (problems.length) {
        console.error("The seed files have problems:");
        problems.forEach((p) => console.error("  - " + p));
        process.exit(1);
    }

    const rows = list.map((p) => ({ p, image: findImage(p.slug) }));
    const live = rows.filter((r) => r.image).length;

    console.table(
        rows.map(({ p, image }) => ({
            product: p.name.length > 52 ? p.name.slice(0, 51) + "…" : p.name,
            type: p.collection,
            amount: amountOf(p),
            price: "₩" + p.price.toLocaleString("en-US"),
            stock: p.stock,
            photo: image ? "yes" : "no",
        }))
    );
    console.log(`${list.length} products, ${live} with a photo, ${list.length - live} without.`);
    if (withMembers) console.log(`${members.length} demo members (finished orders each, ${members.filter((m) => m.image).length} with a photo).`);

    if (dryRun) {
        console.log("Check only: nothing was written.");
        return;
    }

    if (!process.env.MONGO_URL) {
        console.error("MONGO_URL is not set. Fill in .env first.");
        process.exit(1);
    }
    await mongoose.connect(process.env.MONGO_URL);

    let renamed = 0;
    for (const { p } of rows) {
        if (!p.name.startsWith(NEW_BRAND + " ")) continue;
        const key = { productName: p.name, productSize: p.size, productWeight: p.weight };
        if (await ProductModel.exists(key)) continue;
        const res = await ProductModel.updateOne(
            { productName: OLD_BRAND + p.name.slice(NEW_BRAND.length), productSize: p.size, productWeight: p.weight },
            { $set: { productName: p.name } }
        );
        renamed += res.modifiedCount;
    }
    if (renamed) console.log(`${renamed} products renamed from "${OLD_BRAND}" to "${NEW_BRAND}".`);

    let created = 0;
    let updated = 0;
    let wentLive = 0;
    for (const { p, image } of rows) {
        const key = { productName: p.name, productSize: p.size, productWeight: p.weight };
        const existing = await ProductModel.findOne(key).select("productImages").lean();
        const hadPhoto = Boolean(existing?.productImages?.length);

        // fields the file owns: refreshed on every run
        const set: Record<string, unknown> = {
            productCollection: p.collection,
            productPrice: p.price,
            productDesc: p.description,
            productVolume: p.volume ?? 0,
            productCapsules: p.capsules ?? 0,
        };
        // fields the admin owns: written once, when the product is created
        const onInsert: Record<string, unknown> = {
            productLeftCount: p.stock,
            productViews: 0,
        };

        if (image) {
            set.productImages = [copyImage(p.slug, image)];
            if (!hadPhoto) {
                set.productStatus = ProductStatus.PROCESS; // first photo: go live
                wentLive++;
            }
        } else {
            onInsert.productStatus = ProductStatus.PAUSE;
        }

        const res = await ProductModel.updateOne(
            key,
            { $set: set, $setOnInsert: onInsert },
            { upsert: true, runValidators: true }
        );
        if (res.upsertedCount) created++;
        else updated++;
    }

    console.log(`Done. ${created} created, ${updated} updated, ${wentLive} went live (new photo).`);

    if (withMembers) {
        const views = await seedViews();
        const demo = await seedMembers(
            members,
            list.map((p) => ({ name: p.name, size: p.size, weight: p.weight }))
        );
        console.log(`Demo data: ${demo.members} members and ${demo.orders} orders added, ${views} products got 5 to 15 views.`);
        await describeMembers(members);
        console.log("Where to see them: admin panel > Users (all of them), home page > Most active members (the top 4 by points).");
    }
    await mongoose.disconnect();
}

main().catch(async (err) => {
    console.error("Seed failed:", err);
    await mongoose.disconnect().catch(() => undefined);
    process.exit(1);
});
