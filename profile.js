document.addEventListener('DOMContentLoaded', () => {
  // Select input elements
  const usernameInput = document.querySelector('input[placeholder="Enter username"]');
  const bioInput = document.querySelector('input[placeholder="Enter bio"]');
  const emailInput = document.querySelector('input[placeholder="Enter email"]');
  const passwordInput = document.querySelector('input[placeholder="Enter password"]');
  const privateToggle = document.querySelector('input[type="checkbox"]');
  const saveButton = document.querySelector('.save-btn');

  // Select progress bar and count display
  const progressBar = document.querySelector('progress');
  const bioCount = document.querySelector('.bio-length span');

  const MAX_BIO_LENGTH = 2000;

  // 1️⃣ Live bio character update
  bioInput.addEventListener('input', () => {
    const currentLength = bioInput.value.length;

    // Update progress bar and counter
    progressBar.value = currentLength;
    bioCount.textContent = `${currentLength}/${MAX_BIO_LENGTH}`;

    // Optional limit check
    if (currentLength > MAX_BIO_LENGTH) {
      bioInput.value = bioInput.value.substring(0, MAX_BIO_LENGTH);
      progressBar.value = MAX_BIO_LENGTH;
      bioCount.textContent = `${MAX_BIO_LENGTH}/${MAX_BIO_LENGTH}`;
    }
  });

  // 2️⃣ Save button logic
  saveButton.addEventListener('click', (e) => {
    e.preventDefault(); // Prevent page reload

    // Simple validation
    if (
      !usernameInput.value.trim() ||
      !bioInput.value.trim() ||
      !emailInput.value.trim() ||
      !passwordInput.value.trim()
    ) {
      alert("Please fill out all fields before saving.");
      return;
    }

    const userData = {
      username: usernameInput.value.trim(),
      bio: bioInput.value.trim(),
      email: emailInput.value.trim(),
      password: passwordInput.value.trim(), // Don’t log passwords in production!
      privateAccount: privateToggle.checked
    };

    console.log("✅ Profile saved:", userData);
    alert("Your profile settings have been saved successfully!");
  });
});
