const hre = require("hardhat");

async function main() {
  console.log("Memulai deployment smart contract LelangFactory...");

  const LelangFactory = await hre.ethers.getContractFactory("LelangFactory");
  const factory = await LelangFactory.deploy();

  await factory.waitForDeployment();

  const contractAddress = await factory.getAddress();
  console.log(`LelangFactory berhasil dideploy ke: ${contractAddress}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
