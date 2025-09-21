const app = require("./app");

const PORT = process.env.PORT || 5001;

app.listen(PORT, () => {
  console.log(`🚀 Final Backend running on port ${PORT}`);
  console.log(`📊 Connected to CodeClash database`);
});
