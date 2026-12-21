import { shapeIntoMongooseObjectId } from "../libs/config";
import { ProductStatus } from "../libs/enums/product.enum";
import Errors, { HttpCode, Message } from "../libs/Errors";
import { T } from "../libs/types/common";
import { Product, ProductInput, ProductInquiry, ProductUpdateInput } from "../libs/types/product";
import ProductModel from "../schema/Product.model";
import { ObjectId } from "mongoose";
import ViewService from "./View.service";
import { ViewInput } from "../libs/types/views";
import { ViewGroup } from "../libs/enums/view.enum";

class ProductService {

    private readonly productModel;
    public viewService;
    constructor() {
        this.productModel = ProductModel;
        this.viewService = new ViewService();
    }

    /** the filter shared by the product list and the product count */
    private buildMatch(inquiry: Pick<ProductInquiry, "productCollection" | "search">): T {
        const match: T = { productStatus: ProductStatus.PROCESS };
        if (inquiry.productCollection)
            match.productCollection = inquiry.productCollection;
        if (inquiry.search) {
            // search while typing: "(" or "[" must not break the regex
            const text = String(inquiry.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            match.productName = { $regex: new RegExp(text, "i") };
        }
        return match;
    }

    /**SPA */
    public async getProductsCount(inquiry: Pick<ProductInquiry, "productCollection" | "search">): Promise<number> {
        return this.productModel.countDocuments(this.buildMatch(inquiry)).exec();
    }

    public async getProducts(inquiry: ProductInquiry): Promise<Product[]> {
        const match = this.buildMatch(inquiry);

        // _id last: products with the same price or views keep a stable order from page to page
        const sort: T =
            inquiry.order === "productPrice"
                ? { [inquiry.order]: 1, _id: 1 }
                : { [inquiry.order]: -1, _id: -1 };

        const result = await this.productModel
            .aggregate([
                { $match: match },
                { $sort: sort },
                { $skip: (inquiry.page * 1 - 1) * inquiry.limit },
                { $limit: inquiry.limit * 1 },
            ])
            .exec();

        if (!result) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND);

        return result;
    }

    public async getProduct(
        memberId: ObjectId | null,
        id: string
    ): Promise<Product> {
        const productId = shapeIntoMongooseObjectId(id);

        let result = await this.productModel
            .findOne({
                _id: productId,
                productStatus: ProductStatus.PROCESS,
            })
            .exec();
        if (!result) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND);

        // TODO: If authenticated users ===> first ===> view log creation

        if (memberId) {
            //Check View log existence 
            const input: ViewInput = {
                memberId,
                viewRefId: productId,
                viewGroup: ViewGroup.PRODUCT,
            };
            const existView = await this.viewService.checkViewExistence(input);
            console.log("exist:", !!existView);
            if (!existView) {
                //insert new view
                console.log("PLANNING TO INSERT NEW VIEW");
                await this.viewService.insertMemberView(input);

                //increase counts
                result = await this.productModel
                    .findByIdAndUpdate(
                        productId,
                        { $inc: { productViews: +1 } },
                        { new: true })
                    .exec();
            }
        }
        return result;
    }

    /**BSSR */
    public async getAllProducts(): Promise<Product[]> {


        const result = await this.productModel.
            find()
            .exec();
        if (!result) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND);

        return result;
    }


    public async createNewproduct(input: ProductInput): Promise<Product> {
        try {
            return await this.productModel.create(input);
        } catch (err) {
            console.error("Error, model: createNewProduct", err);
            throw new Errors(HttpCode.BAD_REQUEST, Message.CREATE_FAILED);
        }

    }

    public async updateChosenProduct(
        id: string,
        input: ProductUpdateInput
    ): Promise<Product> {

        id = shapeIntoMongooseObjectId(id);
        const result = await this.productModel.
            findOneAndUpdate({ _id: id }, input, { new: true })
            .exec();
        if (!result) throw new Errors(HttpCode.NOT_FOUND, Message.UPDATE_FAILED);

        return result;
    }
}



export default ProductService;  