const signUpButton = document.getElementById("signUp");
const signInButton = document.getElementById("signIn");
const container = document.getElementById("container");

signUpButton.addEventListener("click", () => {
    container.classList.add("right-panel-active");
});

signInButton.addEventListener("click", () => {
    container.classList.remove("right-panel-active");
});

const signupForm = document.getElementById("signupForm");
const password = document.getElementById("password");
const confirmPassword = document.getElementById("confirmPassword");
const errorMsg = document.getElementById("errorMsg");

signupForm.addEventListener("submit", function (e) {
    if (password.value !== confirmPassword.value) {
        e.preventDefault(); // stop form submission
        errorMsg.textContent = "❌ Passwords do not match";
    } else {
        errorMsg.textContent = "";
        alert("✅ Account created successfully!");
    }
});
