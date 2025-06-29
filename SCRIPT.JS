document.addEventListener("DOMContentLoaded", () => {
  const buttons = document.querySelectorAll(".my-button");
  buttons.forEach(button => {
    button.addEventListener("click", () => {
      const level = button.textContent.trim();
      alert(`You selected the ${level} level!`);
    });
  });

  const hostButton = document.querySelector(".host-button");
  if (hostButton) {
    hostButton.addEventListener("click", () => {
      alert("You will be redirected to the competition hosting page soon!");
      setTimeout(() => {
        window.location.href = "/host-competition"; 
      }, 2000);
    });
  }
});