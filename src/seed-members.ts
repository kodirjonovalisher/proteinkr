import fs from "fs";
import path from "path";
import crypto from "crypto";
import * as bcrypt from "bcryptjs";
import mongoose from "mongoose";
import MemberModel from "./schema/Member.model";
import OrderModel from "./schema/Order.model";
import OrderItemModel from "./schema/OrderItem.model";
import ProductModel from "./schema/Product.model";
import { MemberStatus, MemberType } from "./libs/enums/member.enum";
import { OrderStatus } from "./libs/enums/order.enum";
import { ProductStatus } from "./libs/enums/product.enum";
import { DELIVERY_FEE, FREE_DELIVERY_THRESHOLD } from "./libs/config";

/**
 * Demo members for the store (seed/members.json), run from src/seed.ts.
 *
 * - Each member gets 2 or 3 finished orders made from the seed products ("orders" in members.json
 *   sets an exact number, for the very active ones). It only happens when the member has no orders yet,
 *   so running the seed again adds nothing twice.
 * - A member with "image" in members.json gets that photo from seed/images/members/ (copied to uploads/members/).
 * - Their points are the number of orders, the same as the app gives when an order is paid.
 * - Products with fewer than 5 views get 5 to 15 views. Products that already have more are left alone.
 * - The same input always gives the same result (nothing here is really random).
 * - Nobody can log in as a demo member: the password is a random hash that is thrown away.
 */

export interface SeedMember {
    /** shown in the store, e.g. "Qudrat Rakhimov" */
    nick: string;
    phone: string;
    address: string;
    desc: string;
    /** exact number of finished orders, default is 2 or 3 */
    orders?: number;
    /** file name in seed/images/members/ */
    image?: string;
}

/** The fields that identify a product in seed/products.json */
export interface SeedProductKey {
    name: string;
    size: string;
    weight: number;
}

const ROOT = path.join(__dirname, "..");
const MEMBER_IMAGE_DIR = path.join(ROOT, "seed", "images", "members");
const MEMBER_UPLOAD_DIR = path.join(ROOT, "uploads", "members");

const MIN_VIEWS = 5;
const MAX_VIEWS = 15;
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

export function loadMembers(seedDir: string): SeedMember[] {
    const file = path.join(seedDir, "members.json");
    if (!fs.existsSync(file)) return [];
    return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function validateMembers(list: SeedMember[]): string[] {
    const problems: string[] = [];
    const nicks = new Set<string>();
    const phones = new Set<string>();
    list.forEach((m, i) => {
        const at = `member #${i + 1} ${m.nick ?? "(no nick)"}`;
        if (!m.nick || !/^[A-Za-z0-9._-]+( [A-Za-z0-9._-]+)*$/.test(m.nick) || m.nick.length < 3 || m.nick.length > 24)
            problems.push(`${at}: nick must be 3 to 24 letters, digits, dots, dashes or underscores (single spaces are fine)`);
        if (nicks.has(m.nick)) problems.push(`${at}: nick is used twice`);
        nicks.add(m.nick);
        if (!m.phone) problems.push(`${at}: phone is missing`);
        if (phones.has(m.phone)) problems.push(`${at}: phone is used twice`);
        phones.add(m.phone);
        if (!m.address) problems.push(`${at}: address is missing`);
        if (!m.desc) problems.push(`${at}: desc is missing`);
        if (m.orders !== undefined && (!Number.isInteger(m.orders) || m.orders < 1 || m.orders > 20))
            problems.push(`${at}: orders must be a whole number from 1 to 20`);
        if (m.image !== undefined && !fs.existsSync(path.join(MEMBER_IMAGE_DIR, m.image)))
            problems.push(`${at}: photo seed/images/members/${m.image} does not exist`);
    });
    return problems;
}

/* ---- a small seeded random generator, so the result is the same every time ---- */

function hash(text: string): number {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function random(seed: string): () => number {
    let a = hash(seed);
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** whole number from min to max, both included */
function between(r: () => number, min: number, max: number): number {
    return min + Math.floor(r() * (max - min + 1));
}

/** Copies the member photo to uploads/members and returns the path the app stores ("uploads/members/<file>") */
function copyMemberPhoto(file: string): string {
    fs.mkdirSync(MEMBER_UPLOAD_DIR, { recursive: true });
    const name = `seed-${file.toLowerCase()}`;
    fs.copyFileSync(path.join(MEMBER_IMAGE_DIR, file), path.join(MEMBER_UPLOAD_DIR, name));
    return `uploads/members/${name}`;
}

/** Products with fewer than 5 views get 5 to 15. Returns how many were changed. */
export async function seedViews(): Promise<number> {
    const products = await ProductModel.find({ productViews: { $lt: MIN_VIEWS } }).select("_id").lean();
    if (!products.length) return 0;
    await ProductModel.bulkWrite(
        products.map((p) => ({
            updateOne: {
                filter: { _id: p._id, productViews: { $lt: MIN_VIEWS } },
                update: { $set: { productViews: between(random(String(p._id)), MIN_VIEWS, MAX_VIEWS) } },
            },
        }))
    );
    return products.length;
}

/** Adds the members and their finished orders. Returns how many members and orders were added. */
export async function seedMembers(
    list: SeedMember[],
    sold: SeedProductKey[]
): Promise<{ members: number; orders: number }> {
    // the demo members only buy the seed products that are live in the store
    const pool = sold.length
        ? await ProductModel.find({
            productStatus: ProductStatus.PROCESS,
            $or: sold.map((k) => ({ productName: k.name, productSize: k.size, productWeight: k.weight })),
        }).select("_id productPrice").lean()
        : [];

    let members = 0;
    let orders = 0;
    const now = Date.now();

    for (const m of list) {
        const r = random(m.nick);
        const joined = new Date(now - between(r, 80, 120) * DAY);
        const password = await bcrypt.hash(crypto.randomBytes(24).toString("hex"), 10);

        const res = await MemberModel.updateOne(
            { memberNick: m.nick },
            {
                $setOnInsert: {
                    memberPhone: m.phone,
                    memberPassword: password,
                    memberAddress: m.address,
                    memberDesc: m.desc,
                    memberType: MemberType.USER,
                    memberStatus: MemberStatus.ACTIVE,
                    memberPoints: 0,
                    createdAt: joined,
                    updatedAt: joined,
                },
            },
            { upsert: true, timestamps: false }
        );
        if (res.upsertedCount) members++;

        // the photo is refreshed on every run, also for members that were added before
        if (m.image) {
            await MemberModel.updateOne({ memberNick: m.nick }, { $set: { memberImage: copyMemberPhoto(m.image) } }, { timestamps: false });
        }

        const member = await MemberModel.findOne({ memberNick: m.nick }).select("_id").lean();
        if (!member || !pool.length) continue;
        if ((await OrderModel.countDocuments({ memberId: member._id })) > 0) continue;

        const count = m.orders ?? between(r, 2, 3);
        const orderDocs: Record<string, unknown>[] = [];
        const itemDocs: Record<string, unknown>[] = [];

        for (let i = 0; i < count; i++) {
            // 1 to 3 different products, 1 or 2 of each
            const mix = [...pool];
            for (let k = mix.length - 1; k > 0; k--) {
                const j = Math.floor(r() * (k + 1));
                [mix[k], mix[j]] = [mix[j], mix[k]];
            }
            const picked = mix.slice(0, between(r, 1, 3));

            const orderId = new mongoose.Types.ObjectId();
            const made = new Date(now - between(r, 2, 75) * DAY - between(r, 0, 20) * HOUR);
            const done = new Date(made.getTime() + between(r, 2, 48) * HOUR);

            let amount = 0;
            for (const p of picked) {
                const quantity = between(r, 1, 2);
                amount += p.productPrice * quantity;
                itemDocs.push({
                    itemQuantity: quantity,
                    itemPrice: p.productPrice,
                    orderId,
                    productId: p._id,
                    createdAt: made,
                    updatedAt: made,
                    __v: 0,
                });
            }
            const delivery = amount < FREE_DELIVERY_THRESHOLD ? DELIVERY_FEE : 0;
            orderDocs.push({
                _id: orderId,
                orderTotal: amount + delivery,
                orderDelivery: delivery,
                orderStatus: OrderStatus.FINISH,
                memberId: member._id,
                createdAt: made,
                updatedAt: done,
                __v: 0,
            });
        }

        // raw inserts keep the dates above (mongoose would replace them with today)
        await OrderModel.collection.insertMany(orderDocs);
        await OrderItemModel.collection.insertMany(itemDocs);
        await MemberModel.updateOne({ _id: member._id }, { $inc: { memberPoints: count } }, { timestamps: false });
        orders += count;
    }

    return { members, orders };
}

/** What is really in the database for the demo members (read from the database, not from this run) */
export async function describeMembers(list: SeedMember[]): Promise<void> {
    const found = await MemberModel.find({ memberNick: { $in: list.map((m) => m.nick) } })
        .select("memberNick memberStatus memberPoints memberImage")
        .lean();

    const rows = [];
    for (const m of found) {
        rows.push({
            member: m.memberNick,
            status: m.memberStatus,
            points: m.memberPoints,
            photo: m.memberImage ? "yes" : "no",
            orders: await OrderModel.countDocuments({ memberId: m._id }),
        });
    }
    console.table(rows);
    console.log(`${found.length} of ${list.length} demo members are in the database.`);
}
