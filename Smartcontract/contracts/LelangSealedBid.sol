// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract LelangSealedBid {
    struct Bid {
        bytes32 blindedBid;
        uint256 deposit;
    }

    address public seller;
    uint256 public auctionEndTime; // End of bidding phase
    uint256 public revealEndTime;  // End of reveal phase
    uint256 public minBid;         // Minimum bid required
    bool public ended;

    address public highestBidder;
    uint256 public highestBid;

    mapping(address => Bid) private bids;
    mapping(address => uint256) private pendingReturns;

    event BidSubmitted(address indexed bidder, bytes32 blindedBid, uint256 deposit);
    event BidRevealed(address indexed bidder, uint256 value, bool isHighest);
    event AuctionEnded(address winner, uint256 highestBid);

    modifier onlyBefore(uint256 _time) {
        require(block.timestamp < _time, "Waktu fase telah berakhir!");
        _;
    }

    modifier onlyAfter(uint256 _time) {
        require(block.timestamp > _time, "Fase belum dimulai!");
        _;
    }

    constructor(uint256 _biddingDuration, uint256 _revealDuration, uint256 _minBid, address _seller) {
        seller = _seller;
        auctionEndTime = block.timestamp + _biddingDuration;
        revealEndTime = auctionEndTime + _revealDuration;
        minBid = _minBid;
        ended = false;
    }

    function submitBid(bytes32 _blindedBid) external payable onlyBefore(auctionEndTime) {
        require(msg.sender != seller, "Error: Pemilik lelang/Admin tidak diperbolehkan ikut menawar lelang sendiri!");
        require(msg.value >= minBid, "Nominal deposit kurang dari batas minimum!");
        require(bids[msg.sender].blindedBid == 0, "Anda sudah mengajukan penawaran!");
        
        bids[msg.sender] = Bid({
            blindedBid: _blindedBid,
            deposit: msg.value
        });
        
        emit BidSubmitted(msg.sender, _blindedBid, msg.value);
    }

    function verify(uint256 _value, string memory _secret) external onlyAfter(auctionEndTime) onlyBefore(revealEndTime) {
        Bid storage userBid = bids[msg.sender];
        require(userBid.blindedBid != 0, "Anda tidak memiliki penawaran untuk dibuka!");
        require(userBid.blindedBid == keccak256(abi.encodePacked(_value, _secret)), "Hash penawaran tidak cocok!");

        uint256 refund = userBid.deposit;
        bool isHighest = false;
        
        if (userBid.deposit >= _value) {
            if (_value > highestBid) {
                if (highestBidder != address(0)) {
                    pendingReturns[highestBidder] += highestBid;
                }
                highestBid = _value;
                highestBidder = msg.sender;
                refund -= _value;
                isHighest = true;
            }
        }
        
        userBid.blindedBid = 0; // Clear blinded bid to prevent double reveal
        if (refund > 0) {
            payable(msg.sender).transfer(refund);
        }
        
        emit BidRevealed(msg.sender, _value, isHighest);
    }

    function withdraw() external {
        uint256 amount = pendingReturns[msg.sender];
        if (amount > 0) {
            pendingReturns[msg.sender] = 0;
            payable(msg.sender).transfer(amount);
        }
    }

    function endAuction() external onlyAfter(revealEndTime) {
        require(!ended, "Fungsi end lelang sudah pernah dijalankan!");
        ended = true;
        
        emit AuctionEnded(highestBidder, highestBid);
        
        if (highestBid > 0) {
            payable(seller).transfer(highestBid);
        }
    }
    
    // Helper function to check bid status
    function getBidDetails(address _bidder) external view returns (bytes32 blindedBid, uint256 deposit) {
        Bid memory userBid = bids[_bidder];
        return (userBid.blindedBid, userBid.deposit);
    }
}
