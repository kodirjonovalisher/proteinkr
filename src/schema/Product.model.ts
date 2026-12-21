import mongoose, { Schema } from "mongoose";
import { ProductCollection, ProductSize, ProductStatus, ProductWeight } from "../libs/enums/product.enum";

const productSchema = new Schema(
    {
        productStatus: {
            type: String,
            enum: ProductStatus,
            default: ProductStatus.PAUSE,
        },

        productCollection: {
            type: String,
            enum: ProductCollection,
            required: true,
        },

        productName: {
            type: String,
            required: true,
        },

        productPrice: {
            type: Number,
            required: true,
        },

        productLeftCount: {
            type: Number,
            required: true,
        },

        productSize: {
            type: String,
            enum: ProductSize,
            default: ProductSize.NORMAL,
        },

        productWeight: {
            type: Number,
            enum: ProductWeight,
            default: ProductWeight.NONE,
        },

        /** Liters, for liquids and shakers. 0 means not applicable. */
        productVolume: {
            type: Number,
            default: 0,
            set: (v: unknown) => (v === "" || v == null ? 0 : v),
        },

        /** Number of capsules or softgels. 0 means not applicable. */
        productCapsules: {
            type: Number,
            default: 0,
            set: (v: unknown) => (v === "" || v == null ? 0 : v),
        },

        productDesc: {
            type: String,

        },

        productImages: {
            type: [String],
            default: [],
        },

        productViews: {
            type: Number,
            default: 0,
        },
    },
    { timestamps: true } // createdAt, updatedAt;
);

productSchema.index(
    {
        productName: 1,
        productSize: 1,
        productWeight: 1,
    },
    { unique: true }
);

export default mongoose.model("Product", productSchema);