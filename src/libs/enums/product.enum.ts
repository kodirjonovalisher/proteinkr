export enum ProductSize {
    SMALL = "SMALL",
    NORMAL = "NORMAL",
    LARGE = "LARGE",
    SET = "SET",
}

/** Net weight in kilograms. NONE (0) means "not applicable", e.g. for gear. */
export enum ProductWeight {
    NONE = 0,
    KG_0_3 = 0.3,
    KG_0_5 = 0.5,
    KG_0_9 = 0.9,
    KG_1 = 1,
    KG_2 = 2,
    KG_2_3 = 2.3,
    KG_2_5 = 2.5,
    KG_5 = 5,
}

export enum ProductStatus {
    PAUSE = "PAUSE",
    PROCESS = "PROCESS",
    DELETE = "DELETE",
}

export enum ProductCollection {
    PROTEIN = "PROTEIN",
    CREATINE = "CREATINE",
    AMINO = "AMINO",
    VITAMIN = "VITAMIN",
    GEAR = "GEAR",
    DRINK = "DRINK",
    OTHER = "OTHER",
}