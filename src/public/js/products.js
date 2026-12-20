console.log("Products frontend javascript file");

const VALID_IMAGE_TYPES = ["image/jpg", "image/jpeg", "image/png"];

$(function () {
    const $panel = $("#product-panel");
    const $openBtn = $("#new-product-btn");

    function closePanel() {
        $panel.addClass("is-hidden");
        $openBtn.removeClass("is-hidden");
        $("#product-form").get(0).reset();
        $(".slot").removeClass("has-image").find("img").removeAttr("src");
    }

    $openBtn.on("click", () => {
        $panel.removeClass("is-hidden");
        $openBtn.addClass("is-hidden");
        $(".product-name").trigger("focus");
    });

    $("#cancel-btn").on("click", closePanel);

    /** Image slots: preview the chosen file inside its tile */
    $(".slot input[type=file]").on("change", function () {
        const $slot = $(this).closest(".slot");
        const file = this.files[0];

        if (!file) {
            $slot.removeClass("has-image").find("img").removeAttr("src");
            return;
        }
        if (!VALID_IMAGE_TYPES.includes(file.type)) {
            alert("Please insert only jpeg, jpg and png!");
            this.value = "";
            $slot.removeClass("has-image").find("img").removeAttr("src");
            return;
        }

        const reader = new FileReader();
        reader.onload = () => {
            $slot.find("img").attr("src", reader.result);
            $slot.addClass("has-image");
        };
        reader.readAsDataURL(file);
    });

    /** Status select in the table: save immediately */
    $(".product-status-select").on("change", async function () {
        const id = $(this).data("id");
        const productStatus = $(this).val();

        try {
            const response = await axios.post(`/admin/product/${id}`, { productStatus: productStatus });
            if (response.data.data) {
                $(this).trigger("blur");
            } else {
                alert("Product update failed");
            }
        } catch (err) {
            console.log(err);
            alert("Product update failed");
        }
    });
});

function validateForm() {
    const productName = $(".product-name").val();
    const productPrice = $(".product-price").val();
    const productLeftCount = $(".product-left-count").val();
    const productCollection = $(".product-collection").val();
    const productDesc = $(".product-desc").val();
    const productStatus = $(".product-status").val();

    if (
        productName === "" ||
        productPrice === "" ||
        productLeftCount === "" ||
        productCollection === "" ||
        productDesc === "" ||
        productStatus === ""
    ) {
        alert("Please insert all details!");
        return false;
    }
    return true;
}
