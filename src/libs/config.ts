export const AUTH_TIMER = 24;
export const MORGAN_FORMAT = ':method :url :response-time [:status] \n';

/** Delivery rules, amounts in Korean won (KRW). */
export const FREE_DELIVERY_THRESHOLD = 50000;
export const DELIVERY_FEE = 3000;

import mongoose from "mongoose";
export const shapeIntoMongooseObjectId = (target: any) => {
    return typeof target === 'string' ? new mongoose.Types.ObjectId(target) : target;
};
