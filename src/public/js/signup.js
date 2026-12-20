console.log("Signup frontend javascript file");

const VALID_IMAGE_TYPES = ["image/jpg", "image/jpeg", "image/png"];

$(function () {
    $(".member-image").on("change", function () {
        const file = this.files[0];
        if (!file) return;

        if (!VALID_IMAGE_TYPES.includes(file.type)) {
            alert("Please insert only jpeg, jpg and png!");
            this.value = "";
            return;
        }

        $("#file-name").text(file.name);
        const reader = new FileReader();
        reader.onload = () => {
            $("#avatar-preview").empty().append($("<img>", { src: reader.result, alt: "" }));
        };
        reader.readAsDataURL(file);
    });
});

function validateSignupForm() {
    const memberNick = $(".member-nick").val();
    const memberPhone = $(".member-phone").val();
    const memberPassword = $(".member-password").val();
    const confirmPassword = $(".confirm-password").val();

    if (memberNick === "" || memberPhone === "" || memberPassword === "" || confirmPassword === "") {
        alert("Please insert all required inputs!");
        return false;
    }

    if (memberPassword !== confirmPassword) {
        alert("Password differs, please check!");
        return false;
    }

    if (!$(".member-image").get(0).files[0]) {
        alert("Please insert a profile image!");
        return false;
    }
    return true;
}
