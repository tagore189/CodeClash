// Wait until the page content is fully loaded
document.addEventListener("DOMContentLoaded", function () {
  // Grab the form and its input fields
  const form = document.querySelector("form");
  const fullName = document.querySelector("#name");
  const email = document.querySelector("#email");
  const message = document.querySelector("#message");

  // Check if elements exist
  if (!form || !fullName || !email || !message) {
    console.error("Form or one or more input fields not found.");
    return;
  }

  // Handle form submission
  form.addEventListener("submit", function (event) {
    event.preventDefault(); // Prevent default HTML form behavior

    // Simple validation
    if (!fullName.value.trim()) {
      alert("Please enter your full name.");
      fullName.focus();
      return;
    }

    if (!email.value.trim()) {
      alert("Please enter your email.");
      email.focus();
      return;
    }

    if (!message.value.trim()) {
      alert("Please enter your message.");
      message.focus();
      return;
    }

    // Example data structure (you could send this to a server)
    const formData = {
      name: fullName.value.trim(),
      email: email.value.trim(),
      message: message.value.trim()
    };

    // Print to console (or replace this with backend logic)
    console.log("Form submitted successfully:", formData);

    // Display success message
    alert(`Thank you, ${formData.name}! Your message has been submitted.`);

    // Clear the form
    form.reset();
  });
});
