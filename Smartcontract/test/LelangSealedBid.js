const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("LelangFactory & LelangSealedBid", function () {
  let LelangFactory;
  let factory;
  let LelangSealedBid;
  let owner;
  let bidder1;
  let bidder2;
  const minBid = ethers.parseEther("0.1"); // 0.1 ETH min bid
  const biddingDuration = 100; // 100 seconds
  const revealDuration = 100;  // 100 seconds

  beforeEach(async function () {
    [owner, bidder1, bidder2] = await ethers.getSigners();
    
    // Deploy Factory
    LelangFactory = await ethers.getContractFactory("LelangFactory");
    factory = await LelangFactory.deploy();
    await factory.waitForDeployment();

    LelangSealedBid = await ethers.getContractFactory("LelangSealedBid");
  });

  describe("LelangFactory Deployment", function () {
    it("Harus terdeploy dengan daftar lelang kosong", async function () {
      const auctions = await factory.getDeployedAuctions();
      expect(auctions.length).to.equal(0);
    });
  });

  describe("Auction Creation via Factory", function () {
    it("Harus sukses membuat instance lelang baru dan memancarkan event", async function () {
      const assetId = "0x8F9B62A1";
      
      const tx = await factory.connect(owner).createAuction(minBid, biddingDuration, revealDuration, assetId);
      const receipt = await tx.wait();
      
      // Ambil event AuctionCreated
      const event = receipt.logs.find(log => {
        try {
          const parsed = factory.interface.parseLog(log);
          return parsed.name === "AuctionCreated";
        } catch {
          return false;
        }
      });
      
      const parsedEvent = factory.interface.parseLog(event);
      const childAddress = parsedEvent.args.contractAddress;
      
      expect(childAddress).to.not.equal(ethers.ZeroAddress);
      expect(parsedEvent.args.seller).to.equal(owner.address);
      expect(parsedEvent.args.assetId).to.equal(assetId);

      // Verifikasi contract anak
      const lelang = LelangSealedBid.attach(childAddress);
      expect(await lelang.seller()).to.equal(owner.address);
      expect(await lelang.minBid()).to.equal(minBid);
      expect(await lelang.ended()).to.be.false;
    });
  });

  describe("Child Auction Operations", function () {
    let lelang;

    beforeEach(async function () {
      const assetId = "0x8F9B62A1";
      const tx = await factory.connect(owner).createAuction(minBid, biddingDuration, revealDuration, assetId);
      const receipt = await tx.wait();
      const event = receipt.logs.find(log => {
        try {
          return factory.interface.parseLog(log).name === "AuctionCreated";
        } catch {
          return false;
        }
      });
      const childAddress = factory.interface.parseLog(event).args.contractAddress;
      lelang = LelangSealedBid.attach(childAddress);
    });

    it("Harus gagal submitBid jika dilakukan oleh seller (admin)", async function () {
      const bidAmount = ethers.parseEther("0.5");
      const secret = "rahasia123";
      const blindedBid = ethers.solidityPackedKeccak256(["uint256", "string"], [bidAmount, secret]);

      await expect(
        lelang.connect(owner).submitBid(blindedBid, { value: bidAmount })
      ).to.be.revertedWith("Error: Pemilik lelang/Admin tidak diperbolehkan ikut menawar lelang sendiri!");
    });

    it("Harus sukses submitBid, verify, dan endAuction", async function () {
      const bidAmount = ethers.parseEther("0.5");
      const secret = "rahasia123";
      const blindedBid = ethers.solidityPackedKeccak256(["uint256", "string"], [bidAmount, secret]);

      // Submit Bid
      await expect(lelang.connect(bidder1).submitBid(blindedBid, { value: bidAmount }))
        .to.emit(lelang, "BidSubmitted")
        .withArgs(bidder1.address, blindedBid, bidAmount);

      // Fast forward past biddingEndTime
      await ethers.provider.send("evm_increaseTime", [biddingDuration + 1]);
      await ethers.provider.send("evm_mine");

      // Verify / Reveal Bid
      await expect(lelang.connect(bidder1).verify(bidAmount, secret))
        .to.emit(lelang, "BidRevealed")
        .withArgs(bidder1.address, bidAmount, true);

      expect(await lelang.highestBidder()).to.equal(bidder1.address);
      expect(await lelang.highestBid()).to.equal(bidAmount);

      // Fast forward past revealEndTime
      await ethers.provider.send("evm_increaseTime", [revealDuration + 1]);
      await ethers.provider.send("evm_mine");

      // End Auction
      await expect(lelang.connect(owner).endAuction())
        .to.emit(lelang, "AuctionEnded")
        .withArgs(bidder1.address, bidAmount);

      expect(await lelang.ended()).to.be.true;
    });
  });
});
