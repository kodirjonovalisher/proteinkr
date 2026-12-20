console.log("Users frontend javascript file");

$(function () {
    $(".member-status").on("change", async function () {
        const id = $(this).data("id");
        const memberStatus = $(this).val();

        try {
            const response = await axios.post("/admin/user/edit", { _id: id, memberStatus: memberStatus });
            if (response.data.data) {
                $(this).trigger("blur");
            } else {
                alert("User update failed!");
            }
        } catch (err) {
            console.log(err);
            alert("User update failed!");
        }
    });
});
